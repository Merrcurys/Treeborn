import { isTauri } from "@tauri-apps/api/core";
import type { Tree } from "./tree";
import type { TreeInfo, OpenTree } from "./library";
import { pack, unpack } from "./io";

export type User = {
  id: string;
  login: string;
  role: "reader" | "editor" | "admin";
  tree: string | null;
  person: string | null;
};
export const roles = {
  reader: "Читатель",
  editor: "Редактор",
  admin: "Администратор",
};
export const hosted =
  import.meta.env.VITE_TREEBORN_SERVER === "1" && !isTauri();
export let account: User | undefined;
export const admin = () => account?.role === "admin";
export const writable = () => !hosted || account?.role === "editor" || admin();
export const manage = () => !hosted || admin();

async function request(path: string, options: RequestInit = {}) {
  const res = await fetch("/api/" + path, {
    ...options,
    headers: {
      "X-Treeborn": "1",
      ...(account ? { "X-Account": account.id } : {}),
      ...options.headers,
    },
  });
  if (res.status === 401 && account) location.reload();
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.error ||
        "Ошибка сервера " + res.status,
    );
  return res;
}
export async function api<T>(path: string, input?: unknown): Promise<T> {
  const res = await request(
    path,
    input === undefined ? {} : { method: "POST", body: JSON.stringify(input) },
  );
  return res.json();
}
export async function authenticate() {
  account = await api<User>("session");
}
export async function logout() {
  await api("logout", {});
  location.reload();
}

let revision = 0;
const activeKey = () => "server-tree:" + account!.id;
async function load(id: string, backup = false): Promise<OpenTree> {
  const res = await request("trees/" + id + (backup ? "/backup" : ""));
  const bytes = new Uint8Array(await res.arrayBuffer());
  let tree: Tree = { title: "Моё дерево", people: [], families: [] };
  if (bytes.length) {
    const end = bytes.indexOf(10);
    const data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
    const entries: Record<string, Uint8Array> = {
      "tree.json": new TextEncoder().encode(JSON.stringify(data.tree)),
    };
    let offset = end + 1;
    for (const [name, length] of data.files) {
      entries[name] = bytes.subarray(offset, offset + length);
      offset += length;
    }
    tree = unpack(entries);
  }
  if (!backup) {
    revision = Number(res.headers.get("X-Revision"));
    sessionStorage.setItem(activeKey(), id);
  }
  return {
    id,
    tree,
    hasBackup: res.headers.get("X-Backup") === "1",
    adminPerson:
      decodeURIComponent(res.headers.get("X-Profile") || "") || undefined,
  };
}
async function upload(tree: Tree, id?: string, replace = false) {
  const entries = await pack(tree);
  const metadata = JSON.parse(new TextDecoder().decode(entries["tree.json"]));
  delete entries["tree.json"];
  const files = Object.entries(entries).map(([name, value]) => [
    name,
    value.length,
  ]);
  const body = new Blob([
    JSON.stringify({ tree: metadata, files }) + "\n",
    ...(Object.values(entries) as Uint8Array<ArrayBuffer>[]),
  ]);
  if (body.size > 512 * 1024 * 1024)
    throw Error("Дерево с файлами превышает 512 МБ");
  const res = await request(id ? "trees/" + id : "trees", {
    method: id ? "PUT" : "POST",
    body,
    headers: {
      "X-Revision": String(revision),
      "X-Replace": replace ? "1" : "0",
    },
  });
  const result = await res.json();
  revision = result.rev;
  sessionStorage.setItem(activeKey(), result.id);
  return result.id as string;
}
export const remote = {
  async open() {
    const catalog = await api<TreeInfo[]>("trees");
    const id =
      catalog.find((t) => t.id === sessionStorage.getItem(activeKey()))?.id ??
      catalog[0]?.id;
    if (!id) throw Error("Нет доступных деревьев");
    return { catalog, current: await load(id) };
  },
  load,
  async save(id: string, tree: Tree, replace: boolean) {
    await upload(tree, id, replace);
  },
  async create(tree: Tree) {
    return { id: await upload(tree), tree, hasBackup: false };
  },
  async remove(id: string) {
    await request("trees/" + id, {
      method: "DELETE",
      headers: { "X-Revision": String(revision) },
    });
    return (await remote.open()).current;
  },
};
