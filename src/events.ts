import type { Tree } from "./tree";
import { isAdopted } from "./kinship";
export function connections(tree: Tree, root: string) {
  const people = new Map(tree.people.map((p) => [p.id, p]));
  const up = new Map<string, Set<string>>(),
    down = new Map<string, Set<string>>(),
    birthParents = new Map<string, Set<string>>(),
    birthChildren = new Map<string, Set<string>>();
  function add(graph: typeof up, from: string, to: string) {
    if (!graph.has(from)) graph.set(from, new Set());
    graph.get(from)!.add(to);
  }
  for (const f of tree.families)
    for (const p of f.parents)
      for (const c of f.children) {
        add(up, c, p);
        add(down, p, c);
        if (!isAdopted(people.get(c), f)) {
          add(birthParents, c, p);
          add(birthChildren, p, c);
        }
      }
  function walk(ids: Iterable<string>, graph: typeof up) {
    const result = new Map<string, number>();
    for (const id of ids) result.set(id, 0);
    for (const [id, d] of result)
      for (const next of graph.get(id) ?? [])
        if (!result.has(next)) result.set(next, d + 1);
    return result;
  }
  const ancestors = walk([root], up),
    descendants = walk([root], down),
    lineage = walk([root], birthParents);
  // В семью без записанных родителей можно добавить братьев и сестёр.
  for (const f of tree.families)
    if (!f.parents.length && f.children.some((c) => lineage.has(c)))
      for (const c of f.children) if (!lineage.has(c)) lineage.set(c, 0);
  const blood = walk(lineage.keys(), birthChildren);
  ancestors.delete(root);
  descendants.delete(root);
  return { ancestors, descendants, blood, up };
}
export const monthCodes =
  "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
// Именительный, родительный и творительный падежи, затем сокращения.
export const monthWords = [
  "январь января январём янв",
  "февраль февраля февралём фев",
  "март марта мартом мар",
  "апрель апреля апрелем апр",
  "май мая маем",
  "июнь июня июнем июн",
  "июль июля июлем июл",
  "август августа августом авг",
  "сентябрь сентября сентябрём сен сент",
  "октябрь октября октябрём окт",
  "ноябрь ноября ноябрём ноя",
  "декабрь декабря декабрём дек",
].map((row) => row.split(" "));
const monthsByWord = new Map(
  monthWords.flatMap((forms, i) =>
    forms.map((form) => [form.replaceAll("ё", "е"), monthCodes[i]] as const),
  ),
);
export function normalizedDate(raw: string) {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[а-яё]+\.?/gi, (word) => {
      const key = word.replace(".", "").toLowerCase().replaceAll("ё", "е");
      return monthsByWord.get(key) || word;
    })
    .toUpperCase();
}
export function eventDate(raw: string) {
  const s = normalizedDate(raw);
  const ged = s.match(/^(\d{1,2}) ([A-Z]{3})(?: (\d{4}))?$/);
  const iso = s.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  const ru = s.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}))?$/);
  const day = Number(iso?.[3] ?? ged?.[1] ?? ru?.[1]);
  const month = ged
    ? monthCodes.indexOf(ged[2]) + 1
    : Number(iso?.[2] ?? ru?.[2]);
  const year = Number(iso?.[1] ?? ged?.[3] ?? ru?.[3] ?? 0);
  if (!(
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= new Date(year || 2000, month, 0).getDate()
  ))
    return;
  return { day, month, year, key: month * 100 + day };
}
