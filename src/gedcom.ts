import { localDate } from "./dates";
import {
  blank,
  splitGiven,
  givenName,
  sexText,
  labels,
  type RecordNode as N,
  type Tree,
  type Site,
  type Kind,
  type Person,
  type Family,
} from "./tree";
export type Version = "5.5.1" | "7.0";
export const node = (tag: string, value = "", children: N[] = []): N => ({
  tag,
  value,
  children,
});
const all = (n: N, tag: string) => n.children.filter((c) => c.tag === tag);
export const first = (n: N, tag: string) =>
  n.children.find((c) => c.tag === tag);
const val = (n: N | undefined, tag: string) =>
  (n && first(n, tag)?.value) || "";
export const pointer = (v: string) => /^@[^@\s]+@$/.test(v);
export function walk(nodes: N[], visit: (n: N) => void) {
  for (const n of nodes) {
    visit(n);
    walk(n.children, visit);
  }
}
export function patch(n: N, tag: string, value: string) {
  const child = first(n, tag);
  if (!child) {
    if (value) n.children.push(node(tag, value));
    return;
  }
  if (value) child.value = value;
  else n.children.splice(n.children.indexOf(child), 1);
}
export function copy(n: N): N {
  return { ...n, children: n.children.map(copy) };
}
function version(header?: N) {
  return val(header && first(header, "GEDC"), "VERS");
}
export function sourceVersion(t: Tree) {
  return version(t.header) || "без версии";
}

const languages: Record<string, string> = {
  Russian: "ru",
  English: "en",
  French: "fr",
  German: "de",
  Polish: "pl",
  Ukrainian: "uk",
  Belarusian: "be",
  Spanish: "es",
  Italian: "it",
};
const formats: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  bmp: "image/bmp",
  tif: "image/tiff",
  pdf: "application/pdf",
  wav: "audio/wav",
  txt: "text/plain",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};
export const languageCode = (lang: string) => legacy(languages, lang);
export const fileFormat = (mime: string) => legacy(formats, mime);
function legacy(table: Record<string, string>, value: string) {
  return Object.keys(table).find((k) => table[k] === value) ?? value;
}
// CONT and CONC encode a single logical value, including any leading spaces.
export function parseRecords(data: string) {
  const roots: N[] = [],
    stack: N[] = [];
  const v7 = /^1 GEDC\r?\n2 VERS 7\./m.test(data);
  let lineNo = 0;
  for (const line of data.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    lineNo++;
    if (!line.trim()) continue;
    const m = line.match(
      /^(\d+)[ \t]+(?:(@[^@\s]+@)[ \t]+)?([\w-]+)(?:[ \t](.*))?$/,
    );
    if (!m || +m[1] > 99 || +m[1] > stack.length)
      throw Error("Некорректная строка GEDCOM № " + lineNo);
    const level = +m[1],
      tag = m[3].toUpperCase(),
      parent = stack[level - 1];
    let v = m[4] ?? "";
    v = v7 ? v.replace(/^@@/, "@") : v.replace(/@@/g, "@");
    if (v7 && tag === "RESN") v = v.toLowerCase();
    if (tag === "PEDI" && /^(adopted|birth|foster|sealing|other)$/i.test(v))
      v = v.toLowerCase();
    if (v7 && tag === "LANG") v = legacy(languages, v);
    if (v7 && tag === "FORM" && parent?.tag === "FILE") v = legacy(formats, v);
    stack.length = level;
    if (parent && (tag === "CONT" || tag === "CONC")) {
      parent.value += (tag === "CONT" ? "\n" : "") + v;
      continue;
    }
    const n = node(tag === "SNOTE" ? "NOTE" : tag, v);
    if (m[2]) n.id = m[2];
    (parent ? parent.children : roots).push(n);
    stack.push(n);
  }
  return roots;
}
function siteOf(n: N, index: number): Site {
  const place = first(n, "PLAC"),
    map = place && first(place, "MAP");
  const site: Site = {
    index,
    kind: n.tag as Kind,
    value: n.value,
    place: place?.value || "",
    date: val(n, "DATE"),
    type: val(n, "TYPE"),
  };
  const typed = first(n, "DATE")?.dateText;
  if (typed) site.dateText = typed;
  const a = val(map, "LATI"),
    b = val(map, "LONG");
  if (/^[NS]\d+(?:\.\d+)?$/i.test(a) && /^[EW]\d+(?:\.\d+)?$/i.test(b)) {
    const lat = +a.slice(1) * (/^S/i.test(a) ? -1 : 1),
      lng = +b.slice(1) * (/^W/i.test(b) ? -1 : 1);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) site.point = [lat, lng];
  }
  return site;
}
function mapped(n: N, family: boolean) {
  return (
    !!val(n, "PLAC") &&
    (family
      ? ["MARR", "DIV"].includes(n.tag)
      : Object.hasOwn(labels, n.tag) && !["BIRT", "DEAT"].includes(n.tag))
  );
}
export function locations(n: N, family: boolean) {
  return n.children.flatMap((c, i) =>
    mapped(c, family) ? [siteOf(c, i)] : [],
  );
}
function nameOf(n: N) {
  const name = first(n, "NAME"),
    [given = "", family = ""] = (name?.value || "").split("/");
  const last = val(name, "_MARNM") || family.trim() || val(name, "SURN");
  const birth = val(name, "SURN") || family.trim();
  const givn = val(name, "GIVN");
  const explicit = val(name, "_PATR") || val(name, "_PATRONYMIC");
  const written = splitGiven(given);
  const parts =
    !explicit && givn === written.name && written.patronymic
      ? written
      : splitGiven(givn || given, explicit);
  return {
    ...parts,
    last,
    maiden: val(name, "_MAIDEN") || (birth && birth !== last ? birth : ""),
  };
}
const directNote = (r: N) =>
  all(r, "NOTE").find((c) => !pointer(c.value) && !first(c, "_BIO"));
export function fromRecords(roots: N[], title: string): Tree {
  const t: Tree = { people: [], families: [], title, records: [] };
  const ids = new Set<string>();
  for (const n of roots) {
    if (n.id) {
      if (ids.has(n.id))
        throw Error("Повторяющийся идентификатор GEDCOM " + n.id);
      ids.add(n.id);
    }
    if (n.tag === "HEAD") {
      t.header = n;
      continue;
    }
    if (n.tag === "TRLR") continue;
    if (n.tag === "INDI") {
      if (!n.id) throw Error("У человека нет идентификатора GEDCOM");
      const p: Person = {
        ...blank(),
        id: n.id,
        record: n,
        ...nameOf(n),
        sex: val(n, "SEX") || "U",
        note: directNote(n)?.value || "",
        job: val(n, "OCCU"),
        sites: locations(n, false),
      };
      const birth = first(n, "BIRT"),
        death = first(n, "DEAT");
      if (birth) {
        const b = siteOf(birth, 0);
        p.place = b.place;
        p.born = b.date;
        if (b.dateText) p.birthText = b.dateText;
        if (b.point) p.birthPoint = b.point;
      }
      if (death) {
        const d = siteOf(death, 0);
        p.died = d.date || (death.value === "N" ? "" : "Y");
        if (d.dateText) p.deathText = d.dateText;
        p.deathPlace = d.place;
        if (d.point) p.deathPoint = d.point;
      }
      t.people.push(p);
    } else if (n.tag === "FAM") {
      t.families.push({
        record: n,
        parents: n.children
          .filter((c) => ["HUSB", "WIFE"].includes(c.tag))
          .map((c) => c.value),
        children: all(n, "CHIL").map((c) => c.value),
        sites: locations(n, true),
      });
    } else t.records!.push(n);
  }
  if (!t.people.length) throw Error("Нет записей людей INDI");
  const known = new Set(t.people.map((p) => p.id));
  for (const f of t.families) {
    for (const id of [...f.parents, ...f.children])
      if (!known.has(id) && id !== "@VOID@")
        throw Error("Не найден человек " + id + " в семейной записи");
    f.parents = f.parents.filter((id) => known.has(id));
    f.children = f.children.filter((id) => known.has(id));
  }
  return t;
}
export function parseGed(data: string, title: string) {
  return fromRecords(parseRecords(data), title);
}

export function updateDate(
  n: N,
  { date, dateText }: Pick<Site, "date" | "dateText">,
) {
  if (val(n, "DATE") !== date) patch(n, "DATE", date);
  const field = first(n, "DATE");
  if (field) {
    if (dateText) field.dateText = dateText;
    else delete field.dateText;
  }
}
function updateSite(n: N, s: Site) {
  updateDate(n, s);
  if (val(n, "PLAC") !== s.place) patch(n, "PLAC", s.place);
  const place = first(n, "PLAC");
  if (!place) return;
  const old = first(place, "MAP");
  if (s.point) {
    const map = old ?? node("MAP");
    if (!old) place.children.push(map);
    const [lat, lng] = s.point;
    if (String(siteOf(n, 0).point) !== String(s.point)) {
      patch(map, "LATI", (lat < 0 ? "S" : "N") + Math.abs(lat));
      patch(map, "LONG", (lng < 0 ? "W" : "E") + Math.abs(lng));
    }
  } else if (old && siteOf(n, 0).point)
    place.children.splice(place.children.indexOf(old), 1);
}
export function base(owner: Person | Family, tag: string) {
  const n = owner.record ? copy(owner.record) : node(tag);
  const sites = owner.sites ?? [];
  n.children = n.children.filter((c, i) => {
    if (!mapped(c, tag === "FAM")) return true;
    const s = sites.find((x) => x.index === i);
    if (!s) return false;
    updateSite(c, s);
    return true;
  });
  for (const s of sites)
    if (s.index === undefined) {
      const c = node(s.kind, s.value);
      patch(c, "TYPE", s.type || "");
      updateSite(c, s);
      n.children.push(c);
    }
  return n;
}
export function individual(p: Person) {
  const n = base(p, "INDI"),
    prev = nameOf(n);
  if (
    (!p.record && (givenName(p) || p.last || p.maiden)) ||
    givenName(p) !== givenName(prev) ||
    (p.patronymic !== undefined && p.patronymic !== prev.patronymic) ||
    p.last !== prev.last ||
    (p.maiden || "") !== prev.maiden
  ) {
    const name = first(n, "NAME") ?? node("NAME");
    if (!first(n, "NAME")) n.children.unshift(name);
    name.value = givenName(p) + " /" + (p.maiden || p.last) + "/";
    patch(name, "GIVN", givenName(p));
    if (p.patronymic !== undefined)
      patch(
        name,
        first(name, "_PATRONYMIC") ? "_PATRONYMIC" : "_PATR",
        p.patronymic,
      );
    patch(name, "SURN", p.maiden || p.last);
    patch(name, "_MARNM", p.maiden && p.maiden !== p.last ? p.last : "");
    patch(name, "_MAIDEN", p.maiden && p.maiden === p.last ? p.maiden : "");
  }
  if ((val(n, "SEX") || "U") !== p.sex || !p.record) patch(n, "SEX", p.sex);
  for (const kind of ["BIRT", "DEAT"] as const) {
    const birth = kind === "BIRT",
      place = (birth ? p.place : p.deathPlace) || "",
      date = birth ? p.born : p.died === "Y" ? "" : p.died;
    const old = first(n, kind);
    if (!place && !date && (birth || !p.died)) {
      if (
        old &&
        (val(old, "PLAC") || val(old, "DATE") || (!birth && old.value !== "N"))
      ) {
        patch(old, "DATE", "");
        patch(old, "PLAC", "");
        if (!old.children.length) n.children.splice(n.children.indexOf(old), 1);
        else if (!birth) old.value = "N";
      }
      continue;
    }
    const e = old ?? node(kind);
    if (!old) n.children.push(e);
    if (!birth && e.value === "N") e.value = "";
    if (
      !birth &&
      !date &&
      !place &&
      !e.children.length &&
      (!old || val(old, "DATE") || val(old, "PLAC"))
    )
      e.value = "Y";
    updateSite(e, {
      kind,
      date,
      place,
      dateText: birth ? p.birthText : p.deathText,
      point: birth ? p.birthPoint : p.deathPoint,
    });
  }
  if ((p.job || "") !== val(p.record, "OCCU")) {
    const job = first(n, "OCCU");
    if (job && job.children.length) job.value = p.job || "";
    else patch(n, "OCCU", p.job || "");
  }
  const note = directNote(n);
  if (note && note.value !== p.note) {
    if (p.note || note.children.length) note.value = p.note;
    else n.children.splice(n.children.indexOf(note), 1);
  } else if (!note && p.note) n.children.push(node("NOTE", p.note));
  return n;
}

function syncLinks(n: N, tag: string, ids: string[]) {
  const missing = [...ids];
  n.children = n.children.filter((c) => {
    if (c.tag !== tag || c.value === "@VOID@") return true;
    const i = missing.indexOf(c.value);
    if (i < 0) return false;
    missing.splice(i, 1);
    return true;
  });
  for (const id of missing) n.children.push(node(tag, id));
}
export function records(t: Tree) {
  const extra = t.records?.map(copy) ?? [];
  const used = new Set(
    [
      ...extra,
      ...t.people.map((p) => p.record),
      ...t.families.map((f) => f.record),
    ].map((x) => x?.id),
  );
  function allocate(prefix: string, index: number) {
    let id;
    do {
      id = "@" + prefix + ++index + "@";
    } while (used.has(id));
    used.add(id);
    return id;
  }
  const ids = new Map(
    t.people.map((p, i) => [p.id, p.record?.id ?? allocate("I", i)]),
  );
  const people = t.people.map((p) => ({
    ...individual(p),
    id: ids.get(p.id)!,
  }));
  const families = t.families.map((f, i) => {
    const n = base(f, "FAM");
    n.id ??= allocate("F", i);
    const parents = f.parents.map((id) => ids.get(id)!);
    const original = n.children
      .filter((c) => ["HUSB", "WIFE"].includes(c.tag) && c.value !== "@VOID@")
      .map((c) => c.value);
    if (JSON.stringify(parents) !== JSON.stringify(original)) {
      const sex = f.parents.map((id) => t.people.find((p) => p.id === id)?.sex);
      const swap = sex[0] === "F" || sex[1] === "M";
      syncLinks(
        n,
        "HUSB",
        parents.filter((_, j) => Boolean(j) === swap),
      );
      syncLinks(
        n,
        "WIFE",
        parents.filter((_, j) => Boolean(j) !== swap),
      );
    }
    syncLinks(
      n,
      "CHIL",
      f.children.map((id) => ids.get(id)!),
    );
    return n;
  });
  t.people.forEach((p, i) => {
    for (const [role, tag] of [
      ["parents", "FAMS"],
      ["children", "FAMC"],
    ] as const) {
      const links = families.flatMap((f, j) =>
        t.families[j][role].includes(p.id) ? [f.id!] : [],
      );
      syncLinks(people[i], tag, links);
    }
  });
  return [...people, ...families, ...extra];
}
export function summary(t: Tree) {
  const counts: Record<string, number> = Object.create(null);
  walk(records(t), (n) => {
    counts[n.tag] = (counts[n.tag] || 0) + 1;
  });
  return {
    Люди: t.people.length,
    Семьи: t.families.length,
    "Связи с детьми": counts.CHIL || 0,
    Рождения: counts.BIRT || 0,
    Смерти: counts.DEAT || 0,
    Браки: counts.MARR || 0,
    Разводы: counts.DIV || 0,
    Крещения: (counts.CHR || 0) + (counts.BAPM || 0),
    Захоронения: counts.BURI || 0,
    "Другие события": counts.EVEN || 0,
    Места: counts.PLAC || 0,
    Заметки: counts.NOTE || 0,
    Источники: t.records?.filter((n) => n.tag === "SOUR").length || 0,
    "Ссылки на источники":
      (counts.SOUR || 0) -
      (t.records?.filter((n) => n.tag === "SOUR").length || 0),
    "Ссылки на файлы": counts.FILE || 0,
    Файлы: new Set([
      ...t.people.flatMap((p) => p.files.map((a) => a.id)),
      ...Object.values(t.linkedFiles ?? {}).map((a) => a.id),
    ]).size,
  };
}
function writeNode(
  n: N,
  depth: number,
  v7: boolean,
  lines: string[],
  parent = "",
) {
  const tag =
    v7 && n.tag === "NOTE" && (n.id || pointer(n.value)) ? "SNOTE" : n.tag;
  const prefix = depth + " " + (n.id ? n.id + " " : "") + tag;
  let payload = n.value;
  if (v7 && tag === "RESN") payload = payload.toUpperCase();
  if (
    v7 &&
    tag === "PEDI" &&
    /^(adopted|birth|foster|sealing|other)$/.test(payload)
  )
    payload = payload.toUpperCase();
  if (v7 && tag === "LANG" && Object.hasOwn(languages, payload))
    payload = languages[payload];
  if (
    v7 &&
    tag === "FORM" &&
    parent === "FILE" &&
    Object.hasOwn(formats, payload)
  )
    payload = formats[payload];
  for (const [i, value] of payload
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .entries()) {
    let head = i ? depth + 1 + " CONT" : prefix;
    const text =
      pointer(value) && !i
        ? value
        : v7
          ? value.replace(/^@/, "@@")
          : value.replace(/@/g, "@@");
    if (!v7 && head.length + text.length > 253) {
      let chunk = "";
      for (const ch of text.match(/@@|./gu) ?? []) {
        if (head.length + chunk.length + ch.length > 253) {
          lines.push(head + " " + chunk);
          head = depth + 1 + " CONC";
          chunk = "";
        }
        chunk += ch;
      }
      lines.push(head + " " + chunk);
    } else lines.push(head + (text ? " " + text : ""));
  }
  for (const child of n.children) writeNode(child, depth + 1, v7, lines, tag);
}
export function ged(t: Tree, version: Version = "5.5.1") {
  const v7 = version === "7.0",
    head = t.header ? copy(t.header) : node("HEAD");
  const body = records(t);
  const spec = first(head, "GEDC") ?? node("GEDC");
  patch(spec, "VERS", version);
  patch(spec, "FORM", v7 ? "" : "LINEAGE-LINKED");
  head.children = head.children.filter(
    (c) => c.tag !== "GEDC" && c.tag !== "CHAR",
  );
  if (!first(head, "SOUR")) head.children.unshift(node("SOUR", "Treeborn"));
  if (v7) head.children.unshift(spec);
  else {
    let submit = body.find((n) => n.tag === "SUBM" && n.id);
    if (!submit) {
      let id = "@SUB1@",
        i = 1;
      while (body.some((n) => n.id === id)) id = "@SUB" + ++i + "@";
      submit = { ...node("SUBM", "", [node("NAME", "Treeborn")]), id };
      body.push(submit);
    }
    if (!first(head, "SUBM")) patch(head, "SUBM", submit.id!);
    head.children.push(spec, node("CHAR", "UTF-8"));
  }
  const lines: string[] = [];
  for (const n of [head, ...body, node("TRLR")]) writeNode(n, 0, v7, lines);
  const data = lines.join("\r\n") + "\r\n";
  // Compare logical records after decoding, including every nested source, note and link.
  const decoded = parseRecords(data);
  const back = decoded.slice(1, -1);
  if (t.people.length) {
    const imported = fromRecords(decoded, t.title);
    const expected = summary(t);
    expected["Файлы"] = 0;
    if (JSON.stringify(expected) !== JSON.stringify(summary(imported)))
      throw Error("Количество записей после чтения GEDCOM не совпало");
  }
  if (JSON.stringify(back) !== JSON.stringify(body)) {
    const signature = (nodes: N[]) => {
      const out: string[] = [];
      walk(nodes, (n) =>
        out.push(JSON.stringify([n.tag, n.id, n.value, n.children.length])),
      );
      return out.join("\n");
    };
    if (signature(body) !== signature(back))
      throw Error(
        "Проверка GEDCOM не пройдена. Записи изменились при выгрузке.",
      );
  }
  return data;
}
export function details(t: Tree, p: Person) {
  const index = new Map(t.records?.map((n) => [n.id, n]));
  const names: Record<string, string> = {
    NOTE: "Заметка",
    TRAN: "Перевод",
    MIME: "Формат",
    LANG: "Язык",
    NAME: "Имя",
    NICK: "Обиходное имя",
    GIVN: "Личное имя",
    SURN: "Фамилия",
    _PATR: "Отчество",
    _PATRONYMIC: "Отчество",
    _MARNM: "Фамилия в браке",
    _MAIDEN: "Девичья фамилия",
    RELI: "Вероисповедание",
    RESN: "Доступ",
    SEX: "Пол",
    _ILLEGITIMATE: "Внебрачный ребёнок",
    SOUR: "Источник",
    PAGE: "Страница",
    TITL: "Название",
    AUTH: "Автор",
    PUBL: "Публикация",
    TEXT: "Текст",
    DATE: "Дата",
    PLAC: "Место",
    TYPE: "Тип",
    ADDR: "Адрес",

    OBJE: "Медиа",
    FILE: "Файл",
    ...labels,
  };
  const lines: string[] = [];
  function render(n: N, level: number, seen: Set<string>) {
    if (["FAMS", "FAMC", "HUSB", "WIFE", "CHIL"].includes(n.tag)) return;
    const target = pointer(n.value) ? index.get(n.value) : undefined;
    let display = target?.value ?? n.value;
    if (n.tag === "DATE") display = localDate(n.value, n.dateText);
    if (n.tag === "SEX") display = sexText(n.value);
    if (n.tag === "TYPE" && display.toLowerCase() === "comment")
      display = "Комментарий";
    if (n.tag === "RESN")
      display = display
        .replace(/confidential/gi, "Конфиденциально")
        .replace(/privacy/gi, "Личные данные")
        .replace(/locked/gi, "Только чтение");
    if (display === "Y") display = "Да";
    if (display === "N") display = "Нет";
    lines.push("  ".repeat(level) + (names[n.tag] || n.tag) + "  " + display);
    for (const c of n.children) render(c, level + 1, seen);
    if (target && !seen.has(n.value)) {
      seen.add(n.value);
      for (const c of target.children) render(c, level + 1, seen);
    }
  }
  for (const c of individual(p).children) render(c, 0, new Set());
  for (const f of t.families)
    if (f.parents.includes(p.id))
      for (const c of base(f, "FAM").children) render(c, 0, new Set());
  return lines.join("\n");
}
