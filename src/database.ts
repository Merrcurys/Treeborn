import init from "sql.js/dist/sql-wasm-inline.js";
import type { Database } from "sql.js";

const engine = init();
export type Storage = Record<string, Uint8Array>;
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
const tables = ["people", "families", "records"] as const;
function readRows(db: Database, query: string) {
  return db.exec(query)[0]?.values ?? [];
}
export async function toDatabase(entries: Storage) {
  const db = new (await engine).Database();
  try {
    const tree = JSON.parse(decoder.decode(entries["tree.json"]));
    db.run(
      "BEGIN; CREATE TABLE treeborn(version INTEGER, metadata TEXT); CREATE TABLE media(path TEXT PRIMARY KEY, content BLOB NOT NULL)",
    );
    for (const table of tables) {
      db.run(
        "CREATE TABLE " +
          table +
          "(position INTEGER PRIMARY KEY, data TEXT NOT NULL)",
      );
      const insert = db.prepare("INSERT INTO " + table + " VALUES (?,?)");
      for (const [i, row] of (tree[table] ?? []).entries())
        insert.run([i, JSON.stringify(row)]);
      insert.free();
      delete tree[table];
    }
    db.run("INSERT INTO treeborn VALUES (1,?)", [JSON.stringify(tree)]);
    for (const [path, data] of Object.entries(entries))
      if (path.startsWith("media/"))
        db.run("INSERT INTO media VALUES (?,?)", [path, data]);
    db.run("COMMIT");
    return db.export();
  } finally {
    db.close();
  }
}
export async function fromDatabase(bytes: Uint8Array): Promise<Storage> {
  if (decoder.decode(bytes.subarray(0, 16)) !== "SQLite format 3\0")
    throw Error("Это не база SQLite");
  const db = new (await engine).Database(bytes);
  try {
    db.run("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF");
    if (readRows(db, "PRAGMA quick_check")[0]?.[0] !== "ok")
      throw Error("Повреждённая база SQLite");
    if (
      !readRows(
        db,
        "SELECT name FROM sqlite_master WHERE type='table' AND name='treeborn'",
      ).length
    )
      throw Error("Нужна база SQLite, созданная в Treeborn");
    const meta = readRows(db, "SELECT version,metadata FROM treeborn")[0];
    if (meta?.[0] !== 1) throw Error("Неизвестная версия базы Treeborn");
    const tree = JSON.parse(String(meta[1]));
    for (const table of tables)
      tree[table] = readRows(
        db,
        "SELECT data FROM " + table + " ORDER BY position",
      ).map(([v]) => JSON.parse(String(v)));
    const entries: Storage = {
      "tree.json": encoder.encode(JSON.stringify(tree)),
    };
    for (const [path, data] of readRows(db, "SELECT path,content FROM media")) {
      if (
        typeof path !== "string" ||
        !path.startsWith("media/") ||
        !(data instanceof Uint8Array)
      )
        throw Error("Некорректное вложение SQLite");
      entries[path] = data;
    }
    return entries;
  } finally {
    db.close();
  }
}
