import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8").trim();
const { version } = JSON.parse(read("src-tauri/tauri.conf.json"));
const tag = process.env.GITHUB_REF_NAME;
if (
  tag !== "v" + version ||
  !/^v\d+\.\d+\.\d+$/.test(tag) ||
  JSON.parse(read("package.json")).version !== version ||
  read("src-tauri/Cargo.toml").match(/^version = "([^"]+)"/m)?.[1] !== version
)
  throw Error(
    "Версия тега должна совпадать с версиями Treeborn в конфигурации.",
  );
if (!process.env.TAURI_SIGNING_PRIVATE_KEY)
  throw Error("Добавьте TAURI_SIGNING_PRIVATE_KEY в секреты GitHub Actions.");

const platforms = {};
function sign(name, targets) {
  const file = "packages/" + name;
  execFileSync(
    process.execPath,
    [
      "node_modules/@tauri-apps/cli/tauri.js",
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
sign("Treeborn-Windows-x64-setup.exe", ["windows-x86_64"]);
sign("Treeborn-Linux-x64.AppImage", ["linux-x86_64"]);
sign("Treeborn-Linux-x64.deb", ["linux-x86_64-deb"]);
sign("Treeborn-macOS-universal.app.tar.gz", [
  "darwin-x86_64",
  "darwin-aarch64",
]);
writeFileSync(
  "packages/latest.json",
  JSON.stringify({ version, platforms }, null, 2),
);
