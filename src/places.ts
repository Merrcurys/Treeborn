import cities from "./cities.json";
import { full, type Person, type Site, type Tree, type Point } from "./tree";

export const towns = cities as [string, number, number][];
const normalize = (name: string) =>
  name.trim().toLowerCase().replace(/ё/g, "е");
const centers = new Map<string, Point | null>();
for (const [name, lat, lng] of towns) {
  const key = normalize(name);
  centers.set(key, centers.has(key) ? null : [lat, lng]);
}
centers.set("ленинград", centers.get("санкт-петербург")!);
export function approximate(place: string) {
  for (const part of place.split(",")) {
    const key = normalize(part).replace(/^(г\.?\s+|город\s+|.* города\s+)/, "");
    const point = centers.get(key);
    if (point) return point;
  }
}

export type Entry = {
  person: Person;
  name: string;
  site: Site;
  point?: Point;
  original?: Site;
};
export function entries(tree: Tree) {
  const rows: Entry[] = [];
  const byId = new Map(tree.people.map((p) => [p.id, p]));
  function add(
    person: Person,
    site: Site,
    original?: Site,
    name = full(person),
  ) {
    rows.push({
      person,
      name,
      site,
      original,
      point: site.point ?? approximate(site.place),
    });
  }
  for (const p of tree.people) {
    if (p.place)
      add(p, {
        kind: "BIRT",
        place: p.place,
        date: p.born,
        dateText: p.birthText,
        point: p.birthPoint,
      });
    if (p.deathPlace)
      add(p, {
        kind: "DEAT",
        place: p.deathPlace,
        date: p.died === "Y" ? "" : p.died,
        dateText: p.deathText,
        point: p.deathPoint,
      });
    for (const e of p.sites ?? []) add(p, e, e);
  }
  for (const f of tree.families) {
    const parents = f.parents
      .map((id) => byId.get(id))
      .filter((p): p is Person => !!p);
    if (parents.length)
      for (const e of f.sites ?? [])
        add(parents[0], e, e, parents.map(full).join(" · "));
  }
  return rows;
}
export function saveSite(p: Person, site: Site, original?: Site) {
  if (original) {
    Object.assign(original, site);
    return;
  }
  if (site.kind === "BIRT") {
    p.place = site.place;
    p.born = site.date;
    p.birthText = site.dateText;
    p.birthPoint = site.point;
  } else if (site.kind === "DEAT") {
    p.deathPlace = site.place;
    p.died = site.date || "Y";
    p.deathText = site.dateText;
    p.deathPoint = site.point;
  } else {
    p.sites ??= [];
    p.sites.push(site);
  }
}
