import {
  individual,
  updateDate,
  first,
  node,
  base,
  patch,
  locations,
  pointer,
  walk,
  copy,
} from "./gedcom";
import { labels, type Person, type Tree, type RecordNode as N } from "./tree";
import { isAdopted } from "./kinship";
import { dateInput, localDate, sortDate } from "./dates";

export const eventNames: Record<string, string> = {
  ...labels,
  IDNO: "Идентификационный номер",
  SSN: "Номер социального страхования",
  NCHI: "Количество детей",
  NMR: "Количество браков",
  BARM: "Бар-мицва",
  BASM: "Бат-мицва",
  BLES: "Благословение",
  BAPM: "Крещение (баптизм)",
  CHRA: "Крещение взрослого",
  CONF: "Конфирмация",
  FCOM: "Первое причастие",
  ORDN: "Рукоположение",
  ADOP: "Усыновление",
  NATU: "Натурализация",
  EMIG: "Эмиграция",
  IMMI: "Иммиграция",
  CENS: "Перепись",
  GRAD: "Выпуск",
  RETI: "Выход на пенсию",
  PROB: "Утверждение завещания",
  WILL: "Завещание",
  NATI: "Национальность",
  CAST: "Каста",
  TITL: "Дворянский титул",
  DSCR: "Описание внешности",
  RELI: "Вероисповедание",
  FACT: "Другой факт",
  PROP: "Собственность",
  ENGA: "Помолвка",
  ANUL: "Аннулирование брака",
  DIVF: "Заявление на развод",
  MARB: "Объявление о браке",
  MARC: "Брачный договор",
  MARL: "Разрешение на брак",
  MARS: "Брачное соглашение",
};
const presets = (tag: string, titles: string[]) =>
  Object.fromEntries(titles.map((t) => [tag + ":" + t, t]));
export const familyOptions = [
  "MARR",
  "DIV",
  "ENGA",
  "DIVF",
  "ANUL",
  "MARB",
  "MARC",
  "MARL",
  "MARS",
];
export const attributes = [
  "RELI",
  "NATI",
  "DSCR",
  "CAST",
  "TITL",
  "PROP",
  "IDNO",
  "NCHI",
  "NMR",
  "SSN",
  "FACT",
];
export const factOptions: Record<string, string> = {
  ...Object.fromEntries(attributes.map((k) => [k, eventNames[k]])),
  ...presets("FACT", [
    "Рост",
    "Вес",
    "Цвет глаз",
    "Цвет волос",
    "Особые приметы",
    "Группа крови",
    "Резус-фактор",
    "Гаплогруппа",
    "Y-ДНК",
    "мтДНК",
    "Сословие",
    "Родной язык",
    "Характер",
    "Увлечения",
    "Привычки",
    "Воинское звание",
    "Воинская часть",
    "Род войск",
    "Приход",
    "Кладбище",
    "Участок",
    "Ряд",
    "Номер могилы",
    "Статья",
    "Приговор",
    "Место заключения",
  ]),
};
export const options: Record<string, string> = {
  ...Object.fromEntries(
    [
      "CHRA",
      "BLES",
      "BARM",
      "BASM",
      "CONF",
      "FCOM",
      "ORDN",
      "CENS",
      "WILL",
      "PROB",
    ].map((k) => [k, eventNames[k]]),
  ),
  ...presets("EVEN", [
    "Награждение",
    "Мобилизация",
    "Ранение",
    "Плен",
    "Репрессии",
    "Арест",
    "Ссылка",
    "Реабилитация",
    "Переезд",
    "Смена фамилии",
    "Приём на работу",
    "Смена вероисповедания",
    "Получение гражданства",
  ]),
  RESI: "Место жительства",
  CHR: "Крещение",
  BAPM: "Крещение (баптизм)",
  BURI: "Захоронение",
  CREM: "Кремация",
  OCCU: "Профессия",
  EDUC: "Образование",
  "EDUC:Детский сад": "Детский сад",
  "EDUC:Школа": "Школа",
  "EDUC:Техникум": "Техникум",
  "EDUC:ВУЗ": "ВУЗ",
  "EVEN:Военная служба": "Военная служба",
  "EVEN:Религиозное событие": "Религиозное событие",
  NATU: "Натурализация",
  ADOP: "Усыновление",
  EMIG: "Эмиграция",
  IMMI: "Иммиграция",
  GRAD: "Выпуск",
  RETI: "Выход на пенсию",
  EVEN: "Другое событие",
};
export const value = (n: N | undefined, tag: string) =>
  (n && first(n, tag)?.value) || "";
export function factName(n: N) {
  const type = value(n, "TYPE");
  if (type.toLowerCase() === "comment") return "Комментарий";
  return type || eventNames[n.tag] || n.tag;
}
export const restriction = (n: N | undefined) =>
  value(n, "RESN").toLowerCase().split(/,\s*/).includes("confidential");
export function profile(p: Person, t: Tree) {
  const rec = individual(p);
  const name = first(rec, "NAME");
  const family = t.families.flatMap((f, i) =>
    f.parents.includes(p.id) ? [{ i, rec: base(f, "FAM") }] : [],
  );
  return {
    rec,
    family,
    library: (t.records ?? []).map(copy),
    personRefs: new Map(
      t.people.map((person) => [person.id, person.record?.id || newRef("I")]),
    ),
    shared: new Map<string, string[]>(),
    biography:
      rec.children.find((c) => c.tag === "NOTE" && first(c, "_BIO"))?.value ??
      "",
    nick: value(name, "NICK"),
    faith: value(rec, "RELI"),
    private: restriction(rec),
    outside: value(rec, "_ILLEGITIMATE") === "Y",
  };
}
export type Profile = ReturnType<typeof profile>;
export function commitProfile(p: Person, form: Profile, t: Tree) {
  const n = form.rec;
  if (form.library.length || t.records) t.records = form.library;
  const targets = new Set<string>();
  walk([n, ...form.family.map((f) => f.rec)], (c) => {
    if (c.tag === "ASSO") targets.add(c.value);
  });
  for (const person of t.people) {
    if (person.id === p.id) continue;
    const id = form.personRefs.get(person.id);
    const notes = [...form.shared].filter(([, owners]) =>
      owners.includes(person.id),
    );
    if (!notes.length && !(id && targets.has(id) && !person.record?.id))
      continue;
    const record = individual(person);
    if (id && targets.has(id)) record.id = id;
    for (const [ref] of notes) {
      if (!record.children.some((c) => c.tag === "NOTE" && c.value === ref))
        record.children.push(node("NOTE", ref));
    }
    person.record = record;
    person.sites = locations(record, false);
  }
  const bio = n.children.find((c) => c.tag === "NOTE" && first(c, "_BIO"));
  if (bio) {
    if (form.biography) bio.value = form.biography;
    else drop(n, bio);
  } else if (form.biography)
    n.children.push(node("NOTE", form.biography, [node("_BIO", "Y")]));
  let name = first(n, "NAME");
  if (!name && form.nick) {
    name = node("NAME");
    n.children.unshift(name);
  }
  if (name && form.nick !== value(name, "NICK")) patch(name, "NICK", form.nick);
  if (form.faith !== value(n, "RELI")) patch(n, "RELI", form.faith);
  if (form.private !== restriction(n)) {
    const parts = value(n, "RESN")
      .split(/,\s*/)
      .filter((x) => x && x.toLowerCase() !== "confidential");
    if (form.private) parts.push("confidential");
    patch(n, "RESN", parts.join(", "));
  }
  if ((value(n, "_ILLEGITIMATE") === "Y") !== form.outside)
    patch(n, "_ILLEGITIMATE", form.outside ? "Y" : "");
  if (p.job !== undefined && p.job !== value(n, "OCCU")) {
    const job = first(n, "OCCU");
    if (job && job.children.length) job.value = p.job;
    else patch(n, "OCCU", p.job);
  }
  for (const item of form.family) {
    const f = t.families[item.i];
    f.record = item.rec;
    f.sites = locations(item.rec, true);
  }
  p.record = n;
  p.sites = locations(n, false);
  const birth = dateInput(p.born, value(first(n, "BIRT"), "DATE"), p.birthText);
  const death = dateInput(p.died, value(first(n, "DEAT"), "DATE"), p.deathText);
  p.born = birth.date;
  p.died = death.date;
  p.birthText = birth.dateText;
  p.deathText = death.dateText;
  p.record = individual(p);
  p.sites = locations(p.record, false);
}
export function eventRows(rec: N) {
  return rec.children
    .filter(
      (n) =>
        Object.hasOwn(eventNames, n.tag) ||
        (first(n, "DATE") && !["CHAN", "CREA"].includes(n.tag)),
    )
    .map((n) => ({
      tag: n.tag,
      title: factName(n),
      date: value(n, "DATE"),
      dateText: first(n, "DATE")?.dateText,
      text: [n.value === "Y" ? "" : n.value, value(n, "PLAC")]
        .filter(Boolean)
        .join(" · "),
    }));
}
export function timeline(p: Person, t: Tree) {
  return [
    ...eventRows(individual(p)),
    ...t.families
      .filter((f) => f.parents.includes(p.id))
      .flatMap((f) => eventRows(base(f, "FAM"))),
  ].sort((a, b) => sortDate(a.date) - sortDate(b.date));
}
export function textNotes(n: N) {
  return n.children.filter(
    (c) => c.tag === "NOTE" && !pointer(c.value) && !first(c, "_BIO"),
  );
}
export function setValue(n: N, tag: string, v: string) {
  if (tag === "PLAC" && value(n, tag) !== v) {
    const place = first(n, "PLAC");
    if (place) place.children = place.children.filter((c) => c.tag !== "MAP");
  }
  if (tag === "DATE") {
    const old = first(n, "DATE");
    updateDate(n, dateInput(v, old?.value, old?.dateText));
  } else patch(n, tag, v);
}
export function labelDate(n: N) {
  const date = first(n, "DATE");
  return localDate(date?.value || "", date?.dateText);
}

export function closeFamily(t: Tree, id: string) {
  const parentsOf = t.families.filter((f) => f.children.includes(id));
  const parents = new Set(parentsOf.flatMap((f) => f.parents));
  const child = t.people.find((p) => p.id === id);
  const biological = new Set(
    parentsOf.filter((f) => !isAdopted(child, f)).flatMap((f) => f.parents),
  );
  const siblings = t.families
    .filter(
      (f) => parentsOf.includes(f) || f.parents.some((p) => parents.has(p)),
    )
    .flatMap((f) => f.children);
  const unions = t.families.filter((f) => f.parents.includes(id));
  function people(ids: Set<string>) {
    return t.people.filter((p) => p.id !== id && ids.has(p.id));
  }
  return [
    {
      title: "Родители",
      people: people(parents),
      add: biological.size >= 2 ? "" : "Родитель",
    },
    {
      title: "Братья и сёстры",
      people: people(new Set(siblings)),
      add: "Брат или сестра",
    },
    {
      title: "Супруги",
      people: people(new Set(unions.flatMap((f) => f.parents))),
      add: "Супруги",
    },
    {
      title: "Дети",
      people: people(new Set(unions.flatMap((f) => f.children))),
      add: "Ребёнок",
    },
  ];
}

export function references(t: Tree, form: Profile, tag: "SOUR" | "NOTE") {
  const index = new Map(form.library.map((n) => [n.id, n]));
  const links: { context: string; text: string; citation: N }[] = [];
  function visit(rec: N, context: string) {
    for (const child of rec.children) {
      if (child.tag === tag) {
        const target = index.get(child.value);
        const text = [
          value(target, "TITL") || target?.value || child.value,
          value(target, "AUTH"),
          value(child, "PAGE"),
        ]
          .filter(Boolean)
          .join(" · ");
        if (text) links.push({ context, text, citation: child });
      }
      visit(
        child,
        Object.hasOwn(eventNames, child.tag)
          ? factName(child)
          : child.tag === "NAME"
            ? "Имя"
            : context,
      );
    }
  }
  visit(form.rec, "Карточка");
  for (const f of form.family) visit(f.rec, "Семья");
  return links;
}

export function newRef(prefix: string) {
  return (
    "@" + prefix + crypto.randomUUID().replaceAll("-", "").toUpperCase() + "@"
  );
}
export function ensure(n: N, tag: string) {
  if (!first(n, tag)) n.children.push(node(tag));
  return first(n, tag)!;
}
export function drop(n: N, child: N) {
  n.children = n.children.filter((c) => c !== child);
}
export function createRecord(form: Profile, tag: string) {
  const id = newRef(tag[0]);
  form.library.push({ ...node(tag), id });
  return id;
}

// При удалении персоны меняются индексы событий в списке дочерних узлов.
// Сначала переносим правки карты в запись, затем заново строим список мест.
export function removeAssociations(t: Tree, person: Person) {
  const ref = person.record?.id;
  function clean(record: N) {
    if (!ref) return;
    walk([record], (n) => {
      if (n.children.some((c) => c.tag === "ASSO" && c.value === ref))
        n.children = n.children.filter(
          (c) => c.tag !== "ASSO" || c.value !== ref,
        );
    });
  }
  function related(n: N | undefined): boolean {
    return (
      !!ref &&
      !!n?.children.some(
        (c) => (c.tag === "ASSO" && c.value === ref) || related(c),
      )
    );
  }
  const cleanPhoto = (a: Person["files"][number]) => {
    if (a.info)
      a.info.faces = a.info.faces.filter((f) => f.person !== person.id);
  };
  for (const p of t.people) {
    if (p.id === person.id) continue;
    p.files.forEach(cleanPhoto);
    if (!related(p.record)) continue;
    p.record = individual(p);
    clean(p.record);
    p.sites = locations(p.record, false);
  }
  for (const f of t.families) {
    if (!related(f.record)) continue;
    f.record = base(f, "FAM");
    clean(f.record);
    f.sites = locations(f.record, true);
  }
  Object.values(t.linkedFiles ?? {}).forEach(cleanPhoto);
  t.records?.forEach(clean);
}
