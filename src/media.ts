import {
  attachment,
  centered,
  type Attachment,
  type Person,
  type Tree,
} from "./tree";

export type MediaEntry = { item: Attachment; people: Person[] };
export type FileEdit = { item: Attachment; ids: string[] };

// Деревья до появления общих вложений хранили File прямо в карточке.
export function upgradeFiles(tree: Tree) {
  const known = new Map<File, Attachment>();
  function upgrade(value: File | Attachment) {
    if (!(value instanceof File)) return value;
    if (!known.has(value)) known.set(value, attachment(value));
    return known.get(value)!;
  }
  for (const p of tree.people) {
    const legacy = p.files.some((a) => a instanceof File);
    if (!legacy) continue;
    p.files = p.files.map(upgrade);
    const first = p.files.find((a) => !a.document);
    if (first) p.portrait = centered(first.id);
  }
  if (tree.linkedFiles)
    tree.linkedFiles = Object.fromEntries(
      Object.entries(tree.linkedFiles).map(([k, a]) => [k, upgrade(a)]),
    );
  return tree;
}

export function mediaIndex(tree: Tree) {
  const entries = new Map<string, MediaEntry>();
  function entry(item: Attachment) {
    if (!entries.has(item.id)) entries.set(item.id, { item, people: [] });
    return entries.get(item.id)!;
  }
  for (const p of tree.people)
    for (const item of p.files) entry(item).people.push(p);
  for (const item of Object.values(tree.linkedFiles ?? {})) entry(item);
  return entries;
}

// Применяем связи только при сохранении. При снятии одной привязки
// оригинал и кадры остальных участников остаются на месте.
export function applyFile(tree: Tree, { item, ids }: FileEdit) {
  const selected = new Set(ids);
  for (const record of tree.records ?? []) {
    if (
      record.tag === "OBJE" &&
      record.children.some((n) => n.tag === "_FILEID" && n.value === item.id)
    ) {
      const path = record.children.find((n) => n.tag === "FILE");
      if (path) path.value = item.file.name;
    }
  }
  for (const p of tree.people) {
    const index = p.files.findIndex((a) => a.id === item.id);
    if (selected.has(p.id)) {
      if (index < 0) p.files.push(item);
      else p.files[index] = item;
    } else if (index >= 0) {
      p.files.splice(index, 1);
      if (p.portrait?.id === item.id) delete p.portrait;
    }
  }
  for (const [path, a] of Object.entries(tree.linkedFiles ?? {}))
    if (a.id === item.id) tree.linkedFiles![path] = item;
}
