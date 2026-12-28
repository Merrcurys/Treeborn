import { connections } from "./events";
import { localDate, lifeDates } from "./dates";
import { givenName, splitGiven, type Tree, type Person } from "./tree";

// Один контур для SVG на карточке и Path2D при экспорте.
const side = 26;
const inner = side * 0.82;
export const memorialRibbon = {
  side,
  path: `M0 ${inner} L${inner} 0 H${side} L0 ${side} Z`,
  color: (dark: boolean) => (dark ? "#96a49f" : "#48433f"),
};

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
// Для сокращённого вида идём от предков вниз, а затем добавляем
// супругов ровно один раз. Через супругов к их родителям не переходим.
export function branchView(
  tree: Tree,
  root: string,
  scope: string,
  expanded: string[],
) {
  const hidden = new Set<string>();
  if (scope === "all" || !root) return { visible: tree, hidden };

  const { ancestors, descendants, blood } = connections(tree, root);
  const direct = new Set([root, ...ancestors.keys(), ...descendants.keys()]);
  const base = scope === "compact" ? new Set(blood.keys()) : new Set(direct);
  const neighbors = new Map(tree.people.map((p) => [p.id, new Set<string>()]));
  for (const { parents, children } of tree.families) {
    if (!parents.length)
      for (const child of children)
        for (const other of children)
          if (other !== child) neighbors.get(child)?.add(other);
    if (scope === "compact" && parents.some((id) => blood.has(id)))
      for (const id of parents) base.add(id);
    if (scope === "children" && parents.some((id) => direct.has(id)))
      for (const id of children) base.add(id);
    for (const parent of parents) {
      for (const other of [...parents, ...children]) {
        if (parent === other || !neighbors.has(other) || !neighbors.has(parent))
          continue;
        neighbors.get(parent)!.add(other);
        neighbors.get(other)!.add(parent);
      }
    }
  }

  // Останавливаемся на уже видимых карточках, чтобы раскрытие одной
  // ветки не затрагивало соседние ветви через общего родственника.
  const visible = new Set(base);
  const queue = new Set(expanded.filter((id) => base.has(id)));
  for (const id of queue)
    for (const next of neighbors.get(id) ?? [])
      if (!visible.has(next)) {
        visible.add(next);
        queue.add(next);
      }
  for (const id of visible)
    for (const next of neighbors.get(id) ?? [])
      if (!visible.has(next)) {
        hidden.add(id);
        break;
      }
  return { visible: filterTree(tree, visible), hidden };
}
export function filterTree(t: Tree, ids: Set<string>): Tree {
  const keep = (id: string) => ids.has(id);
  return {
    ...t,
    people: t.people.filter((p) => keep(p.id)),
    families: t.families
      .filter((f) => !f.parents.length || f.parents.some(keep))
      .map((f) => ({
        ...f,
        parents: f.parents.filter(keep),
        children: f.children.filter(keep),
      }))
      .filter(
        (f) => f.parents.length + f.children.length > 1,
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
