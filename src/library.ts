import { hosted, remote } from "./server";
import {
  createStore,
  promisifyRequest,
  get,
  getMany,
  keys,
  set,
  setMany,
} from "idb-keyval";
import { upgradeFiles } from "./media";
import { demo, type Tree } from "./tree";

// У первого дерева остаются прежние ключи, в том числе для резервной копии.
const original = "treeborn";
const activeKey = "treeborn-active";
const infoPrefix = "treeborn-info:";
export type TreeInfo = { id: string; title: string; count: number };
export type OpenTree = {
  id: string;
  tree: Tree;
  hasBackup: boolean;
  adminPerson?: string;
};

export function treeInfo(id: string, tree: Tree): TreeInfo {
  return { id, title: tree.title || "Моё дерево", count: tree.people.length };
}

export async function saveTree(id: string, tree: Tree, backup?: Tree) {
  if (hosted) return remote.save(id, tree, !!backup);
  const entries: [string, unknown][] = [
    [id, tree],
    [infoPrefix + id, treeInfo(id, tree)],
  ];
  if (backup) {
    entries.push([id + "-backup", backup], [id + "-backup-time", Date.now()]);
  }
  await setMany(entries);
}

export async function createTree(tree: Tree): Promise<OpenTree> {
  if (hosted) return remote.create(tree);
  const id = "treeborn:" + crypto.randomUUID();
  await setMany([
    [id, tree],
    [infoPrefix + id, treeInfo(id, tree)],
    [activeKey, id],
  ]);
  return { id, tree, hasBackup: false };
}

export async function readBackup(id: string) {
  if (hosted) return (await remote.load(id, true)).tree;
  const backup = await get<Tree>(id + "-backup");
  if (!backup) throw Error("Нет резервной копии этого дерева");
  return upgradeFiles(backup);
}

async function readTree(id: string): Promise<OpenTree> {
  const [stored, time] = await Promise.all([
    get<Tree>(id),
    get<number>(id + "-backup-time"),
  ]);
  if (!stored) throw Error("Не удалось найти выбранное дерево");
  const tree = upgradeFiles(stored);
  tree.root ??=
    tree.people.find((p) => p.id === "I9")?.id ?? tree.people[0]?.id;
  return { id, tree, hasBackup: !!time };
}

export async function switchTree(id: string) {
  if (hosted) return remote.load(id);
  const next = await readTree(id);
  await set(activeKey, id);
  return next;
}

// Та же база, что у idb-keyval. Удаление и смена активного дерева атомарны.
const libraryStore = createStore("keyval-store", "keyval");
export async function deleteTree(
  id: string,
  nextId?: string,
): Promise<OpenTree> {
  if (hosted) return remote.remove(id);
  if (id === nextId || (id !== original && !id.startsWith("treeborn:")))
    throw Error("Неверное дерево для удаления");
  const next: OpenTree = nextId
    ? await readTree(nextId)
    : {
        id: "treeborn:" + crypto.randomUUID(),
        tree: { title: "Моё дерево", people: [], families: [] },
        hasBackup: false,
      };
  await libraryStore("readwrite", (store) => {
    if (!nextId) {
      store.put(next.tree, next.id);
      store.put(treeInfo(next.id, next.tree), infoPrefix + next.id);
    }
    store.put(next.id, activeKey);
    for (const key of [
      id,
      infoPrefix + id,
      id + "-backup",
      id + "-backup-time",
    ])
      store.delete(key);
    return promisifyRequest(store.transaction);
  });
  return next;
}

export async function openLibrary() {
  if (hosted) return remote.open();
  // Для меню нужны только названия и счётчики, без загрузки чужих вложений.
  const ids = await keys<string>();
  const active = (await get<string>(activeKey)) ?? original;
  const firstRun =
    active === original &&
    !ids.includes(original) &&
    !ids.includes(infoPrefix + original);
  const current = firstRun
    ? { id: original, tree: await demo(), hasBackup: false }
    : await readTree(active);
  const entries = await getMany<TreeInfo>(
    ids.filter((id) => typeof id === "string" && id.startsWith(infoPrefix)),
  );
  const catalog = entries.filter((entry): entry is TreeInfo => !!entry);
  if (!ids.includes(infoPrefix + active)) {
    const info = treeInfo(active, current.tree);
    if (firstRun) await saveTree(active, current.tree);
    else await set(infoPrefix + active, info);
    catalog.push(info);
  }
  return { current, catalog };
}
