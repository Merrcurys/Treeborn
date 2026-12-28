import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const number = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const fields = [
  ["package.json", /("version": ")([^"]+)"/],
  ["package-lock.json", /("version": ")([^"]+)"/g, 2],
  ["src-tauri/tauri.conf.json", /("version": ")([^"]+)"/],
  ["src-tauri/Cargo.toml", /^(version = ")([^"]+)"/m],
  ["src-tauri/Cargo.lock", /(name = "treeborn"\r?\nversion = ")([^"]+)"/],
];

export function version(root, next, write = false) {
  const read = (file) => readFileSync(resolve(root, file), "utf8");
  const current = JSON.parse(read("package.json")).version;
  const lock = JSON.parse(read("package-lock.json"));
  if (
    ![current, next].every(
      (v) =>
        typeof v === "string" &&
        number.test(v) &&
        v.split(".").every((n) => Number.isSafeInteger(+n)),
    )
  ) {
    throw Error("Ожидается версия X.Y.Z без префикса v.");
  }
  if (lock.version !== current || lock.packages[""].version !== current)
    throw Error("Версия package-lock.json не совпадает.");
  if (!write && next !== current)
    throw Error("Тег и версия проекта не совпадают.");
  if (write && next.localeCompare(current, "en", { numeric: true }) < 0)
    throw Error("Нельзя уменьшить версию.");
  const changes = fields.map(([file, re, count = 1]) => {
    let found = 0;
    const data = read(file).replace(re, (match, prefix, old) => {
      if (found >= count) return match;
      if (old !== current) throw Error("Версия не совпадает в " + file);
      found++;
      return prefix + next + '"';
    });
    if (found !== count) throw Error("Не найдена версия в " + file);
    return [resolve(root, file), data];
  });
  if (write && next !== current)
    for (const [file, data] of changes) writeFileSync(file, data);
  return next;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next =
    process.env.TREEBORN_VERSION ||
    JSON.parse(readFileSync("package.json", "utf8")).version;
  console.log(
    "Treeborn",
    version(".", next, Boolean(process.env.TREEBORN_VERSION)),
  );
}
