import type { Tree, Person } from "./tree";
export const defaults = {
  scope: "all",
  lineColor: "mono",
  patronymic: true,
  maiden: false,
  ribbon: true,
  relations: true,
  horizontal: false,
  dates: "all",
  avatars: true,
  background: true,
  dots: false,
  reverse: false,
};
export function lineages(t: Tree, root: string) {
  const direct = new Set([root]);
  for (const up of [true, false]) {
    const seen = new Set([root]);
    const adjacent = new Map<string, string[]>();
    for (const f of t.families)
      for (const id of up ? f.children : f.parents) {
        if (!adjacent.has(id)) adjacent.set(id, []);
        adjacent.get(id)!.push(...(up ? f.parents : f.children));
      }
    for (const id of seen)
      for (const other of adjacent.get(id) ?? []) {
        seen.add(other);
        direct.add(other);
      }
  }
  const children = new Set(direct);
  for (const f of t.families)
    if (f.parents.some((id) => direct.has(id)))
      for (const id of f.children) children.add(id);
  return { direct, children };
}
export function filterTree(t: Tree, ids: Set<string>): Tree {
  const keep = (id: string) => ids.has(id);
  return {
    ...t,
    people: t.people.filter((p) => keep(p.id)),
    families: t.families
      .map((f) => ({
        parents: f.parents.filter(keep),
        children: f.children.filter(keep),
      }))
      .filter(
        (f) => f.parents.length && (f.children.length || f.parents.length > 1),
      ),
  };
}
export function displayName(p: Person, show: boolean) {
  return show
    ? p.name
    : p.name.replace(
        /\s+\S+(?:вич|вна|ична|инична|ич|овна|евна|оглы|кызы)$/iu,
        "",
      );
}
function date(d: string) {
  if (d === "Y") return "?";
  return d.replace(/^(\d{1,2}) ([A-Z]{3}) (\d{4})$/, (s, day, m, y) => {
    const month =
      "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ").indexOf(m) +
      1;
    return month
      ? day.padStart(2, "0") + "." + String(month).padStart(2, "0") + "." + y
      : s;
  });
}
export function life(p: Person) {
  return p.died ? (date(p.born) || "?") + " – " + date(p.died) : date(p.born);
}
