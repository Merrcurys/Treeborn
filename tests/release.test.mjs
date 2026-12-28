import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { resolve, join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { version } from "../.github/version.mjs";

function project(t) {
  const temp = tmpdir();
  const root = mkdtempSync(join(temp, "treeborn-release-"));
  t.after(() => {
    if (dirname(root) === temp) rmSync(root, { recursive: true, force: true });
  });
  const put = (name, data) => writeFileSync(join(root, name), data);
  mkdirSync(join(root, "src-tauri"));
  mkdirSync(join(root, "packages"));
  for (const name of ["package.json", "src-tauri/tauri.conf.json"])
    put(name, '{"version": "0.9.9"}');
  put(
    "package-lock.json",
    '{"version": "0.9.9","packages":{"":{"version": "0.9.9"},"example":{"version": "0.9.9"}}}',
  );
  put("src-tauri/Cargo.toml", '[package]\nversion = "0.9.9"\n');
  put("src-tauri/Cargo.lock", 'name = "treeborn"\nversion = "0.9.9"\n');
  return { root, put };
}

test("Синхронизация пяти файлов и отказ при несовпадении версий", (t) => {
  const { root, put } = project(t);
  for (const invalid of [
    "0.9.8",
    "v1.0.0",
    "1.02.0",
    "1.2.3\n",
    "1.0.0;echo",
  ]) {
    assert.throws(() => version(root, invalid, true));
  }
  assert.throws(() => version(root, "0.10.0"));
  version(root, "0.10.0", true);
  assert.equal(version(root, "0.10.0"), "0.10.0");
  assert.equal(
    JSON.parse(readFileSync(join(root, "package-lock.json"))).packages.example
      .version,
    "0.9.9",
  );
  put("src-tauri/Cargo.lock", 'name = "treeborn"\nversion = "0.8.0"\n');
  assert.throws(() => version(root, "0.11.0", true));
  assert.equal(
    JSON.parse(readFileSync(join(root, "package.json"))).version,
    "0.10.0",
  );
});

test("Пакеты обновлений для пяти сборок и обеих архитектур macOS", (t) => {
  const { root, put } = project(t);
  const cli = resolve("node_modules/@tauri-apps/cli/tauri.js");
  const key = join(root, "fixture.key");
  execFileSync(
    process.execPath,
    [cli, "signer", "generate", "--ci", "-w", key],
    { cwd: root, stdio: "ignore" },
  );
  const files = [
    "Web.zip",
    "macOS-universal.dmg",
    "macOS-universal.app.tar.gz",
  ];
  for (const arch of ["x64", "arm64"])
    files.push(
      "Windows-" + arch + "-Portable.zip",
      "Windows-" + arch + "-setup.exe",
      "Linux-" + arch + ".deb",
      "Linux-" + arch + ".AppImage",
    );
  for (const file of files) put("packages/Treeborn-" + file, "fixture " + file);
  const env = {
    ...process.env,
    GITHUB_REPOSITORY: "example/Treeborn",
    RELEASE_TAG: "v0.9.9",
    TAURI_SIGNING_PRIVATE_KEY: readFileSync(key, "utf8").trim(),
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "",
  };
  delete env.TAURI_SIGNING_PRIVATE_KEY_PATH;
  execFileSync(process.execPath, [resolve(".github/sign-updates.mjs")], {
    cwd: root,
    env,
  });
  const { platforms, version } = JSON.parse(
    readFileSync(join(root, "packages/latest.json")),
  );
  assert.equal(version, "0.9.9");
  assert.equal(Object.keys(platforms).length, 8);
  for (const { url, signature } of Object.values(platforms)) {
    assert.ok(
      url.startsWith(
        "https://github.com/example/Treeborn/releases/download/v0.9.9/Treeborn-",
      ),
    );
    assert.match(
      Buffer.from(signature, "base64").toString(),
      /version:0\.9\.9/,
    );
  }
  assert.match(platforms["windows-aarch64"].url, /arm64-setup\.exe$/);
  assert.match(platforms["linux-aarch64-deb"].url, /arm64\.deb$/);
  assert.deepEqual(platforms["darwin-aarch64"], platforms["darwin-x86_64"]);
});
