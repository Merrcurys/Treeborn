import {
  full,
  type Person,
  type Attachment,
  type Crop,
  type Tree,
  type RecordNode as N,
} from "./tree";
import { records, fromRecords, walk } from "./gedcom";
const key = (p: Person) =>
  full(p).trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
export function candidates(a: Tree, b: Tree) {
  const index = new Map<string, Person[]>();
  for (const p of a.people) {
    const k = key(p);
    if (k) index.set(k, [...(index.get(k) ?? []), p]);
  }
  return b.people.flatMap((p) => {
    const matches = index.get(key(p)) ?? [];
    return matches.length
      ? [
          {
            p,
            matches: matches.sort(
              (x, y) => Number(y.born === p.born) - Number(x.born === p.born),
            ),
          },
        ]
      : [];
  });
}
function combine(a: N, b: N) {
  const existing = a.children.map((c) => JSON.stringify(c));
  for (const c of b.children) {
    const i = existing.indexOf(JSON.stringify(c));
    if (i >= 0) existing.splice(i, 1);
    else a.children.push(c);
  }
}
export function merge(a: Tree, b: Tree, links: Record<string, string>) {
  const left = records(a),
    right = records(b);
  const used = new Set(left.map((n) => n.id));
  const rename = new Map<string, string>();
  let serial = 0;
  for (const n of right)
    if (n.id) {
      let id = n.id;
      while (used.has(id)) id = "@T" + ++serial + "@";
      used.add(id);
      rename.set(n.id, id);
    }
  const join = new Map<N, N>();
  const claimed = new Set<string>();
  b.people.forEach((p, i) => {
    const id = links[p.id];
    if (!id) return;
    const j = a.people.findIndex((x) => x.id === id);
    if (j < 0 || claimed.has(id))
      throw Error(
        "Проверьте выбранные совпадения. Каждую карточку можно выбрать один раз.",
      );
    claimed.add(id);
    rename.set(right[i].id!, left[j].id!);
    join.set(right[i], left[j]);
  });
  const familyKey = (f: N, map?: Map<string, string>) =>
    f.children
      .filter((c) => ["HUSB", "WIFE", "CHIL"].includes(c.tag))
      .map((c) => c.tag + (map?.get(c.value) ?? c.value))
      .sort()
      .join("|");
  for (const n of right)
    if (n.tag === "FAM") {
      const k = familyKey(n, rename);
      const match =
        k &&
        left.find(
          (x) =>
            x.tag === "FAM" &&
            familyKey(x) === k &&
            ![...join.values()].includes(x),
        );
      if (match) {
        rename.set(n.id!, match.id!);
        join.set(n, match);
      }
    }
  walk(right, (n) => {
    if (n.id) n.id = rename.get(n.id)!;
    if (rename.has(n.value)) n.value = rename.get(n.value)!;
  });
  const files = new Map<string, Attachment[]>();
  const portraits = new Map<string, Crop>();
  const existing = new Set([
    ...a.people.flatMap((p) => p.files.map((x) => x.id)),
    ...Object.values(a.linkedFiles ?? {}).map((x) => x.id),
  ]);
  const incoming = new Map<string, Attachment>();
  function importFile(item: Attachment) {
    if (!existing.has(item.id)) return item;
    if (!incoming.has(item.id))
      incoming.set(item.id, { ...item, id: crypto.randomUUID() });
    return incoming.get(item.id)!;
  }
  function withFaces(item: Attachment, tree: Tree, list: N[]) {
    if (!item.info?.faces.length) return item;
    return {
      ...item,
      info: {
        ...item.info,
        faces: item.info.faces.flatMap((f) => {
          const i = tree.people.findIndex((p) => p.id === f.person);
          return i < 0 ? [] : [{ ...f, person: list[i].id! }];
        }),
      },
    };
  }
  for (const [list, t] of [
    [left, a],
    [right, b],
  ] as const)
    t.people.forEach((p, i) => {
      const id = list[i].id!;
      const attachments = p.files.map((item) =>
        withFaces(list === right ? importFile(item) : item, t, list),
      );
      files.set(id, [...(files.get(id) ?? []), ...attachments]);
      if (p.portrait && !portraits.has(id)) {
        const pos = p.files.findIndex((f) => f.id === p.portrait!.id);
        if (pos >= 0)
          portraits.set(id, { ...p.portrait, id: attachments[pos].id });
      }
    });
  walk(right, (n) => {
    if (n.tag === "_FILEID" && incoming.has(n.value))
      n.value = incoming.get(n.value)!.id;
  });
  for (const n of right) {
    const dest = join.get(n);
    if (dest) combine(dest, n);
    else left.push(n);
  }
  const result = fromRecords(left, a.title);
  result.header = a.header;
  result.root =
    left[a.people.findIndex((x) => x.id === a.root)]?.id ??
    result.people[0]?.id;
  for (const p of result.people) {
    p.files = files.get(p.id) ?? [];
    if (portraits.has(p.id)) p.portrait = portraits.get(p.id);
  }
  result.linkedFiles = { ...a.linkedFiles };
  for (const [path, file] of Object.entries(b.linkedFiles ?? {})) {
    let k = path;
    while (Object.hasOwn(result.linkedFiles, k)) k = "import/" + k;
    result.linkedFiles[k] = importFile(file);
  }
  return result;
}
