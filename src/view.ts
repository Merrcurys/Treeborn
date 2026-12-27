import { localDate, lifeDates } from "./dates";
import { givenName, splitGiven, type Tree, type Person } from "./tree";
export const defaults = {
  scope: "all",
  lineColor: "mono",
  patronymic: true,
  maiden: true,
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
    ? givenName(p)
    : p.patronymic === undefined
      ? splitGiven(p.name).name
      : p.name;
}
export function maidenLine(p: Person) {
  const maiden = p.maiden?.trim();
  return maiden && maiden !== p.last.trim() ? "(" + maiden + ")" : "";
}
export function life(p: Person) {
  return lifeDates(
    localDate(p.born, p.birthText),
    localDate(p.died, p.deathText),
  );
}
export function cardDates(p: Person, setting: string) {
  return setting === "all" || (setting === "dead" && p.died) ? life(p) : "";
}
