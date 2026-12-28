import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { version as checkVersion } from "./version.mjs";

const read = (file) => readFileSync(file, "utf8").trim();
const tag = process.env.RELEASE_TAG;
if (!tag?.startsWith("v")) throw Error("Нужен тег версии vX.Y.Z");
const version = checkVersion(".", tag.slice(1));
if (!process.env.TAURI_SIGNING_PRIVATE_KEY)
  throw Error("Добавьте TAURI_SIGNING_PRIVATE_KEY в секреты GitHub Actions.");

const platforms = {};
function sign(name, targets) {
  const file = "packages/" + name;
  execFileSync(
    process.execPath,
    [
      fileURLToPath(
        new URL("../node_modules/@tauri-apps/cli/tauri.js", import.meta.url),
      ),
      "signer",
      "sign",
      "--app-version",
      version,
      file,
    ],
    { stdio: "inherit" },
  );
  const signature = read(file + ".sig");
  const url =
    "https://github.com/" +
    process.env.GITHUB_REPOSITORY +
    "/releases/download/" +
    tag +
    "/" +
    name;
  for (const target of targets) platforms[target] = { url, signature };
}
for (const name of [
  "Treeborn-Web.zip",
  "Treeborn-macOS-universal.dmg",
  "Treeborn-Windows-x64-Portable.zip",
  "Treeborn-Windows-arm64-Portable.zip",
]) {
  if (!statSync("packages/" + name).size) throw Error("Пустой архив " + name);
}
for (const [arch, target] of [
  ["x64", "x86_64"],
  ["arm64", "aarch64"],
]) {
  sign("Treeborn-Windows-" + arch + "-setup.exe", ["windows-" + target]);
  sign("Treeborn-Linux-" + arch + ".AppImage", ["linux-" + target]);
  sign("Treeborn-Linux-" + arch + ".deb", ["linux-" + target + "-deb"]);
}
sign("Treeborn-macOS-universal.app.tar.gz", [
  "darwin-x86_64",
  "darwin-aarch64",
]);
writeFileSync(
  "packages/latest.json",
  JSON.stringify({ version, platforms }, null, 2),
);
