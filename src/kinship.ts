import type { Tree, Person, Family } from "./tree";

// Тип родства относится к связи ребёнка с конкретной семьёй.
export function isAdopted(child: Person | undefined, family: Family) {
  const id = family.record?.id;
  return (
    !!id &&
    !!child?.record?.children.some(
      (link) =>
        link.tag === "FAMC" &&
        link.value === id &&
        link.children.some(
          (c) => c.tag === "PEDI" && c.value.toLowerCase() === "adopted",
        ),
    )
  );
}

export function adoptiveRole(person: Person, parent: boolean) {
  if (person.sex === "F") return parent ? "Приёмная мать" : "Приёмная дочь";
  if (person.sex === "M") return parent ? "Приёмный отец" : "Приёмный сын";
  return parent ? "Приёмный родитель" : "Приёмный ребёнок";
}
const plural = [
  "",
  "Двоюродн",
  "Троюродн",
  "Четвероюродн",
  "Пятиюродн",
  "Шестиюродн",
  "Семиюродн",
  "Восьмиюродн",
];
function label(p: Person, up: number, down: number) {
  const f = p.sex === "F",
    unknown = !["F", "M"].includes(p.sex);
  const pair = (m: string, w: string, u: string) => (unknown ? u : f ? w : m);
  const diff = up - down,
    degree = Math.min(up, down) - (diff === 0 ? 1 : 0);
  if (!up && !down) return "Я";
  const base =
    diff === 0
      ? pair("Брат", "Сестра", "Брат / сестра")
      : diff === 1
        ? down
          ? pair("Дядя", "Тётя", "Дядя / тётя")
          : pair("Отец", "Мать", "Родитель")
        : diff === -1
          ? up
            ? pair("Племянник", "Племянница", "Племянник / племянница")
            : pair("Сын", "Дочь", "Ребёнок")
          : diff > 0
            ? pair("Дед", "Бабушка", "Предок")
            : pair("Внук", "Внучка", "Потомок");
  const n = Math.abs(diff) - 2;
  const noun =
    n > 0 && !unknown
      ? (n > 2 ? "Пра(" + n + ")" : "Пра" + "пра".repeat(n - 1)) +
        base.toLowerCase()
      : base;
  const order = Math.abs(diff) === 1 ? degree - 1 : degree;
  if (order < 1) return noun;
  if (!plural[order] || unknown) return noun + " (" + (order + 1) + "-юродн.)";
  return plural[order] + (f ? "ая " : "ый ") + noun.toLowerCase();
}
export function kinship(
  t: Tree,
  root: string,
  onPath?: (id: string, up: number, down: number) => void,
) {
  const people = new Map(t.people.map((p) => [p.id, p]));
  const edges = new Map(
    t.people.map((p) => [
      p.id,
      {
        parents: new Set<string>(),
        children: new Set<string>(),
        mates: new Set<string>(),
        siblings: new Set<string>(),
      },
    ]),
  );
  for (const f of t.families) {
    if (!f.parents.length)
      for (const child of f.children)
        for (const sibling of f.children)
          if (child !== sibling) edges.get(child)?.siblings.add(sibling);
    for (const p of f.parents) {
      for (const c of f.children) {
        edges.get(p)?.children.add(c);
        edges.get(c)?.parents.add(p);
      }
      for (const other of f.parents)
        if (other !== p) edges.get(p)?.mates.add(other);
    }
  }
  const result = new Map<string, string>();
  if (!people.has(root)) return result;
  function blood(start: string, suffix: string) {
    const seen = new Set<string>();
    const queue = [{ id: start, up: 0, down: 0 }];
    for (const { id, up, down } of queue) {
      const key = (down ? "d" : "u") + id;
      if (seen.has(key) || !people.has(id)) continue;
      seen.add(key);
      const person = people.get(id)!;
      if (!result.has(id)) {
        result.set(id, label(person, up, down) + suffix);
        onPath?.(id, up, down);
      }
      const e = edges.get(id)!;
      if (!down) {
        for (const sibling of e.siblings)
          queue.push({ id: sibling, up: up + 1, down: 1 });
        for (const next of e.parents)
          queue.push({ id: next, up: up + 1, down });
      }
      for (const next of e.children)
        queue.push({ id: next, up, down: down + 1 });
    }
  }
  blood(root, "");
  for (const f of t.families) {
    if (f.children.includes(root) && isAdopted(people.get(root), f))
      for (const id of f.parents)
        result.set(id, adoptiveRole(people.get(id)!, true));
    if (f.parents.includes(root))
      for (const id of f.children)
        if (isAdopted(people.get(id), f))
          result.set(id, adoptiveRole(people.get(id)!, false));
  }
  const spouse = (p: Person) =>
    p.sex === "F" ? "Жена" : p.sex === "M" ? "Муж" : "Супруг(а)";

  const cases: Record<string, string> = {
    брат: "брата",
    сестра: "сестры",
    сын: "сына",
    дочь: "дочери",
    отец: "отца",
    мать: "матери",
    дед: "деда",
    бабушка: "бабушки",
    дядя: "дяди",
    тётя: "тёти",
    внук: "внука",
    внучка: "внучки",
    племянник: "племянника",
    племянница: "племянницы",
    ребёнок: "ребёнка",
    родитель: "родителя",
  };
  for (const [id, title] of [...result]) {
    const noun = title.toLowerCase().split(" ").at(-1)!;
    const base = Object.keys(cases).find((k) => noun.endsWith(k));
    for (const next of edges.get(id)!.mates) {
      if (result.has(next)) continue;
      const mate = spouse(people.get(next)!);
      if (id === root) result.set(next, mate);
      else if (base && !title.includes("/"))
        result.set(
          next,
          mate +
            " " +
            title
              .toLowerCase()
              .replace("юродная ", "юродной ")
              .replace("юродный ", "юродного ")
              .slice(0, -base.length) +
            cases[base],
        );
    }
  }
  return result;
}

function groupName(up: number, down: number) {
  const delta = up - down;
  const depth = Math.abs(delta);
  const order = Math.min(up, down) - Number(depth < 2);
  const prefix =
    order < 1
      ? ""
      : plural[order]
        ? plural[order] + "ые "
        : order + 1 + "-юродные ";
  const great =
    depth <= 2
      ? ""
      : depth <= 4
        ? "пра".repeat(depth - 2)
        : "пра(" + (depth - 2) + ")";
  const name =
    delta === 0
      ? "братья и сёстры"
      : delta === 1
        ? down
          ? "дяди и тёти"
          : "родители"
        : delta === -1
          ? up
            ? "племянники и племянницы"
            : "дети"
          : delta > 0
            ? great + "дедушки и " + great + "бабушки"
            : great + "внуки и " + great + "внучки";
  return prefix ? prefix + name : name[0].toUpperCase() + name.slice(1);
}

export function kinshipStats(tree: Tree, root: string, people: Person[]) {
  const paths = new Map<string, { up: number; down: number }>();
  kinship(tree, root, (id, up, down) => paths.set(id, { up, down }));
  const spouses = new Set(
    tree.families
      .filter((f) => f.parents.includes(root))
      .flatMap((f) => f.parents),
  );
  const groups = new Map<
    string,
    {
      title: string;
      men: number;
      women: number;
      total: number;
      order: number;
      depth: number;
    }
  >();
  let close = 0,
    distant = 0;
  for (const p of people) {
    if (p.id === root) continue;
    const path = paths.get(p.id);
    if (!path && !spouses.has(p.id)) continue;
    const { up, down } = path ?? { up: 0, down: 0 };
    if (up + down <= 2 || spouses.has(p.id)) close++;
    else distant++;
    const title = path ? groupName(up, down) : "Супруги";
    const group = groups.get(title) ?? {
      title,
      men: 0,
      women: 0,
      total: 0,
      order: Math.min(up, down),
      depth: up - down,
    };
    group.total++;
    if (p.sex === "M") group.men++;
    if (p.sex === "F") group.women++;
    groups.set(title, group);
  }
  return {
    close,
    distant,
    other: people.length - close - distant,
    groups: [...groups.values()].sort(
      (a, b) =>
        a.order - b.order ||
        Number(a.depth <= 0) - Number(b.depth <= 0) ||
        Math.abs(a.depth) - Math.abs(b.depth),
    ),
  };
}
