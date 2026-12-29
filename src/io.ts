import {
  blank,
  attachment,
  centered,
  photo,
  type Attachment,
  type Tree,
  type RecordNode as N,
  type Site,
  labels,
  full,
} from "./tree";
import {
  ged,
  parseGed,
  records,
  walk,
  summary,
  pointer,
  locations,
} from "./gedcom";
export { ged, parseGed };
import type { Storage } from "./database";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
export async function download(file: File) {
  if (isTauri()) {
    const path = await save({ defaultPath: file.name });
    if (path) await writeFile(path, new Uint8Array(await file.arrayBuffer()));
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}

const limit = 512 * 1024 * 1024;
type Ref = {
  path: string;
  name: string;
  type: string;
  modified: number;
  id?: string;
  document?: boolean;
  note?: string;
  info?: Attachment["info"];
};
export async function pack(t: Tree) {
  const entries: Storage = {};
  const stored = new Map<string, Ref>();
  async function store(
    { id, file: f, document, note, info }: Attachment,
    folder: string,
    i: number,
  ) {
    const existing = stored.get(id);
    if (existing) return existing;
    const path =
      "media/" + folder + "/" + i + "-" + f.name.replace(/[\\/:]/g, "_");
    const ref = {
      id,
      document,
      note,
      info,
      path,
      name: f.name,
      type: f.type,
      modified: f.lastModified,
    };
    stored.set(id, ref);
    entries[path] = new Uint8Array(await f.arrayBuffer());
    return ref;
  }
  const people = await Promise.all(
    t.people.map(async (p, i) => ({
      ...p,
      files: await Promise.all(p.files.map((f, j) => store(f, String(i), j))),
    })),
  );
  const linkedFiles = Object.fromEntries(
    await Promise.all(
      Object.entries(t.linkedFiles ?? {}).map(async ([key, f], i) => [
        key,
        await store(f, "linked", i),
      ]),
    ),
  );
  entries["tree.json"] = strToU8(
    JSON.stringify({ ...t, people, linkedFiles, inventory: summary(t) }),
  );
  return entries;
}
function validateSites(sites?: Site[]) {
  if (
    sites &&
    (!Array.isArray(sites) ||
      sites.some(
        (s) =>
          !Object.hasOwn(labels, s.kind) ||
          typeof s.place !== "string" ||
          typeof s.date !== "string" ||
          (s.dateText !== undefined && typeof s.dateText !== "string"),
      ))
  )
    throw Error("Некорректное событие");
}
export class InventoryError extends Error {
  constructor(
    readonly differences: string[],
    readonly events: string[],
    readonly repaired?: Tree,
  ) {
    super(
      "Состав дерева отличается от сохранённой описи. " +
        differences.join(". "),
    );
  }
}

function differences(saved: Record<string, unknown>, tree: Tree) {
  const actual: Record<string, number> = summary(tree);
  const keys = new Set([...Object.keys(actual), ...Object.keys(saved)]);
  return [...keys].flatMap((key) => {
    const expected = saved[key];
    if (!Object.hasOwn(actual, key))
      return ["Неизвестный показатель в описи: " + key];
    if (
      typeof expected !== "number" ||
      !Number.isSafeInteger(expected) ||
      expected < 0
    )
      return [key + " — неверный счётчик в описи"];
    return expected === actual[key]
      ? []
      : [key + " — в описи " + expected + ", найдено " + actual[key]];
  });
}

// Пробуем вернуть только пропущенные ссылки на исходные узлы GEDCOM.
// Не меняем опись и не угадываем, какие из нескольких событий надо вернуть.
function diagnose(t: Tree, saved: Record<string, unknown>, diff: string[]) {
  const events: string[] = [];
  let ambiguous = false;
  function restoreSites<
    T extends Tree["people"][number] | Tree["families"][number],
  >(owner: T, family: boolean, title: string): T {
    if (!owner.record) return owner;
    const sites = owner.sites ?? [];
    const original = locations(owner.record, family);
    const missing = original.filter(
      (s) => !sites.some((x) => x.index === s.index),
    );
    if (!missing.length) return owner;
    if (
      sites.some(
        (s) =>
          s.index === undefined ||
          !original.some((x) => x.index === s.index && x.kind === s.kind),
      )
    )
      ambiguous = true;
    validateSites(missing);
    for (const site of missing)
      events.push(title + " — " + labels[site.kind] + " · " + site.place);
    return { ...owner, sites: [...sites, ...missing] };
  }
  const candidate = {
    ...t,
    people: t.people.map((p) => restoreSites(p, false, full(p) || p.id)),
    families: t.families.map((f, i) =>
      restoreSites(f, true, "Семья №" + (i + 1)),
    ),
  };
  if (!ambiguous && events.length && !differences(saved, candidate).length) {
    validateRecords(candidate);
    return new InventoryError(diff, events, candidate);
  }
  return new InventoryError(diff, events);
}

export function unpack(entries: Storage): Tree {
  if (!entries["tree.json"]) throw Error("Нет tree.json в архиве Treeborn");
  const raw = JSON.parse(strFromU8(entries["tree.json"]));
  const t = raw as Tree;
  if (
    !Array.isArray(t.people) ||
    !Array.isArray(t.families) ||
    typeof t.title !== "string"
  )
    throw Error("Неверный формат дерева");
  const stored = new Map<string, { item: Attachment; path: string }>();
  function restore({
    id,
    document,
    note,
    info,
    path,
    name,
    type,
    modified,
  }: Ref) {
    if (
      info !== undefined &&
      (!info ||
        typeof info.date !== "string" ||
        typeof info.place !== "string" ||
        !Array.isArray(info.faces) ||
        info.faces.some(
          (f) =>
            !f ||
            typeof f.person !== "string" ||
            ![f.x, f.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
        ))
    )
      throw Error("Некорректные данные о съёмке");
    if (note !== undefined && typeof note !== "string")
      throw Error("Некорректное примечание файла");
    if (!Object.hasOwn(entries, path) || !path.startsWith("media/"))
      throw Error("Нет вложения " + name);
    if (
      id !== undefined &&
      (typeof id !== "string" ||
        !/^[\da-f-]{36}$/i.test(id) ||
        typeof document !== "boolean")
    )
      throw Error("Некорректное описание вложения");
    const existing = id && stored.get(id);
    if (existing) {
      if (
        existing.path !== path ||
        existing.item.document !== document ||
        existing.item.note !== note ||
        JSON.stringify(existing.item.info) !== JSON.stringify(info) ||
        existing.item.file.name !== name ||
        existing.item.file.type !== type
      )
        throw Error("Не совпадают сведения об общем файле");
      return existing.item;
    }
    const file = new File([new Uint8Array(entries[path])], name, {
      type,
      lastModified: modified,
    });
    if (!id) return attachment(file);
    if (!document && !photo(file)) throw Error("Неверный тип фотографии");
    const item = { id, file, document: !!document, note, info };
    stored.set(id, { item, path });
    return item;
  }
  const ids = new Set<string>();
  for (const p of t.people) {
    if (
      !p.id ||
      ids.has(p.id) ||
      !Array.isArray(p.files) ||
      [p.birthText, p.deathText].some(
        (v) => v !== undefined && typeof v !== "string",
      ) ||
      Object.keys(blank()).some(
        (k) =>
          k !== "files" &&
          typeof (p as unknown as Record<string, unknown>)[k] !== "string",
      )
    )
      throw Error("Ошибка данных человека");
    ids.add(p.id);
    validateSites(p.sites);
    const refs = p.files as unknown as Ref[];
    p.files = refs.map(restore);
    if (new Set(p.files.map((a) => a.id)).size !== p.files.length)
      throw Error("Повторная привязка файла");
    const first = p.files.find((a) => !a.document);
    if (first && refs.every((r) => !r.id)) p.portrait = centered(first.id);
    const crop = p.portrait;
    if (
      crop !== undefined &&
      (!crop ||
        !p.files.some((a) => a.id === crop.id && photo(a.file)) ||
        ![crop.x, crop.y, crop.zoom].every(Number.isFinite) ||
        crop.x < 0 ||
        crop.x > 1 ||
        crop.y < 0 ||
        crop.y > 1 ||
        crop.zoom < 1 ||
        crop.zoom > 8)
    )
      throw Error("Ошибка кадрирования аватара");
  }
  t.linkedFiles = Object.fromEntries(
    Object.entries(raw.linkedFiles ?? {}).map(([k, v]) => [
      k,
      restore(v as Ref),
    ]),
  );
  for (const f of t.families) {
    if (
      !Array.isArray(f.parents) ||
      !Array.isArray(f.children) ||
      ![...f.parents, ...f.children].every((id) => ids.has(id))
    )
      throw Error("Ошибка связей");
    validateSites(f.sites);
  }
  validateRecords(t);
  const saved = raw.inventory;
  delete raw.inventory;
  if (saved !== undefined) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved))
      throw Error("Повреждена контрольная опись дерева");
    const diff = differences(saved, t);
    if (diff.length) throw diagnose(t, saved, diff);
  }
  return t;
}

function validateRecords(t: Tree) {
  walk(records(t), (n) => {
    if (
      !/^[\w-]+$/.test(n.tag) ||
      typeof n.value !== "string" ||
      (n.dateText !== undefined && typeof n.dateText !== "string")
    )
      throw Error("Повреждённая запись GEDCOM");
  });
}
function unzip(bytes: Uint8Array) {
  let total = 0;
  return unzipSync(bytes, {
    filter: (e) => {
      total += e.originalSize;
      if (total > limit) throw Error("Архив превышает 512 МБ после распаковки");
      return true;
    },
  });
}
async function verify(t: Tree, entries: Storage, original: Storage) {
  const restored = unpack(entries);
  if (JSON.stringify(summary(t)) !== JSON.stringify(summary(restored)))
    throw Error("Количество записей после восстановления не совпало");
  for (const [i, p] of t.people.entries()) {
    const restoredPerson = restored.people[i];
    if (
      JSON.stringify(p.portrait) !== JSON.stringify(restoredPerson.portrait) ||
      p.files.length !== restoredPerson.files.length ||
      p.files.some(
        (a, j) =>
          a.id !== restoredPerson.files[j].id ||
          a.note !== restoredPerson.files[j].note ||
          JSON.stringify(a.info) !==
            JSON.stringify(restoredPerson.files[j].info) ||
          a.file.name !== restoredPerson.files[j].file.name ||
          a.document !== restoredPerson.files[j].document,
      )
    )
      throw Error("При восстановлении изменились связи файлов");
  }
  for (const [key, bytes] of Object.entries(original)) {
    if (key === "tree.json") continue;
    const saved = entries[key];
    if (
      !saved ||
      saved.length !== bytes.length ||
      !bytes.every((b, i) => b === saved[i])
    )
      throw Error("Проверка содержимого не пройдена: " + key);
  }
}
export async function archive(t: Tree) {
  const entries = await pack(t);
  entries["tree.ged"] = strToU8(ged(t));
  if (Object.values(entries).reduce((sum, b) => sum + b.length, 0) > limit)
    throw Error("Архив больше 512 МБ. Используйте SQLite.");
  const zip = zipSync(entries, { level: 1 });
  await verify(t, unzip(zip), entries);
  return zip;
}
export async function database(t: Tree) {
  const { toDatabase, fromDatabase } = await import("./database");
  const entries = await pack(t),
    bytes = await toDatabase(entries);
  await verify(t, await fromDatabase(bytes), entries);
  return bytes;
}
function decode(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 254)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255)
    return new TextDecoder("utf-16be").decode(bytes);
  if (
    /^1 CHAR ANSEL\s*$/im.test(strFromU8(bytes.subarray(0, 2000))) &&
    bytes.some((b) => b > 127)
  )
    throw Error("Для ANSEL сначала сохраните файл в UTF-8");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}
function filename(s: string) {
  try {
    s = decodeURIComponent(s);
  } catch {
    /* A literal percent is allowed in a file name. */
  }
  return s.replace(/\\/g, "/").split("/").pop()?.toLowerCase() || "";
}
function filesOf(nodes: N[]) {
  const refs = new Set<string>();
  walk(nodes, (n) => {
    if (n.tag === "FILE" && n.value) refs.add(n.value);
  });
  return refs;
}
// Only user-selected files and files inside the archive are eligible. Never fetch a URI.
export function linkMedia(t: Tree, files: File[], entries?: Storage) {
  const nodes = records(t),
    refs = filesOf(nodes),
    found = new Map<string, Attachment>();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const used = new Set<string>();
  for (const path of refs) {
    const name = filename(path);
    const choices = files.filter((f) => f.name.toLowerCase() === name);
    if (
      choices.length === 1 &&
      [...refs].filter((v) => filename(v) === name).length === 1
    )
      found.set(path, attachment(choices[0]));
    if (!entries) continue;
    let key = path.replace(/\\/g, "/").replace(/^\.\//, "");
    try {
      key = decodeURIComponent(key);
    } catch {
      /* use original name */
    }
    if (!Object.hasOwn(entries, key)) continue;
    const type: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      webp: "image/webp",
      pdf: "application/pdf",
    };
    found.set(
      path,
      attachment(
        new File([new Uint8Array(entries[key])], key.split("/").pop()!, {
          type: type[name.split(".").pop()!] || "",
        }),
      ),
    );
  }
  t.people.forEach((p, i) => {
    const paths = filesOf([nodes[i]]);
    walk([nodes[i]], (n) => {
      if (n.tag === "OBJE" && pointer(n.value)) {
        const target = byId.get(n.value);
        if (target) for (const path of filesOf([target])) paths.add(path);
      }
    });
    for (const path of paths) {
      const f = found.get(path);
      if (f) {
        p.files.push(f);
        if (!p.portrait && !f.document) p.portrait = centered(f.id);
        used.add(path);
      }
    }
  });
  t.linkedFiles = Object.fromEntries(
    [...found].filter(([path]) => !used.has(path)),
  );
  return refs.size - found.size;
}
export async function importData(file: File, files: File[] = []) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = file.name.replace(/\.[^.]+$/, "");
  if (/\.(db|sqlite|sqlite3)$/i.test(file.name))
    return {
      tree: unpack(await (await import("./database")).fromDatabase(bytes)),
      missing: 0,
    };
  let data = bytes,
    entries: Storage | undefined;
  if (/\.(zip|gdz)$/i.test(file.name)) {
    entries = unzip(bytes);
    if (entries["tree.json"]) return { tree: unpack(entries), missing: 0 };
    const keys = Object.keys(entries).filter((k) => /\.ged(com)?$/i.test(k));
    if (keys.length !== 1)
      throw Error("В архиве нужен один файл GEDCOM или дерево Treeborn");
    data = new Uint8Array(entries[keys[0]]);
  }
  const tree = parseGed(decode(data), title);
  const missing = linkMedia(tree, files, entries);
  return { tree, missing };
}
export async function read(file: File) {
  return (await importData(file)).tree;
}
