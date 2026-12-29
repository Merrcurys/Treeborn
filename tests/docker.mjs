import assert from "node:assert/strict";
import { launchBrowser } from "./browser.mjs";
const base = "http://127.0.0.1:8080";
const headers = { "X-Treeborn": "1" };
const browser = await launchBrowser();
const errors = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function login(login, password) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base);
  await p.getByLabel("Логин").fill(login);
  await p.getByLabel("Пароль").fill(password);
  await click(p, "Войти");
  await p.locator(".heading").waitFor();
  return p;
}
const call = (p, path, method = "GET", data, extra = {}) =>
  p.request.fetch(base + "/api/" + path, {
    method,
    headers: { ...headers, ...extra },
    data,
  });
try {
  assert.equal((await fetch(base + "/api/trees", { headers })).status, 401);
  const a = await login("admin", process.env.TEST_ADMIN_PASSWORD);
  await a
    .locator("input[hidden]")
    .first()
    .setInputFiles([
      {
        name: "Тест.ged",
        buffer: Buffer.from(
          "0 @I1@ INDI\n1 NAME Иван /Тестов/\n1 OBJE\n2 FILE sample.txt\n0 TRLR",
        ),
        mimeType: "application/octet-stream",
      },
      {
        name: "sample.txt",
        buffer: Buffer.from("Тест"),
        mimeType: "text/plain",
      },
    ]);
  await click(a, "Заменить дерево");
  await a.locator(".person").first().click();
  await click(a, "Создать аккаунт");
  const dialog = a.locator("dialog[open]");
  await click(dialog, "Создать аккаунт");
  const loginName = await dialog.getByLabel("Логин").inputValue();
  const password = await dialog.getByLabel("Пароль").inputValue();
  await click(dialog, "Готово");
  const users = await (await call(a, "users")).json();
  const linked = users.find((u) => u.login === loginName);
  assert.ok(linked.person);
  const r = await login(loginName, password);
  await r.locator(".person").first().click();
  assert.equal(await r.getByLabel("Изменить", { exact: true }).count(), 0);
  assert.equal(await r.getByTitle("Пользователи").count(), 0);
  const path = "trees/" + linked.tree;
  assert.equal((await call(r, "users")).status(), 403);
  assert.equal((await call(r, path, "PUT", "x")).status(), 403);
  assert.equal((await call(r, path + "/backup")).status(), 403);
  assert.equal((await call(r, "trees", "POST", "x")).status(), 403);
  const other = await call(
    a,
    "trees",
    "POST",
    Buffer.from(
      '{"tree":{"title":"Other","people":[],"families":[]},"files":[]}\n',
    ),
  );
  assert.equal(other.status(), 200);
  assert.equal(
    (await call(r, "trees/" + (await other.json()).id)).status(),
    403,
  );
  assert.equal((await (await call(r, "trees")).json()).length, 1);
  const role = await call(a, "users", "POST", {
    action: "role",
    id: linked.id,
    role: "editor",
  });
  assert.equal(role.status(), 200);
  assert.equal((await call(r, path)).status(), 401);
  const e = await login(loginName, password);
  const old = await call(e, path);
  assert.equal((await call(e, path + "/backup")).status(), 403);
  assert.equal(
    (
      await call(e, "users", "POST", { action: "create", role: "admin" })
    ).status(),
    403,
  );
  assert.equal(
    (
      await call(e, path, "PUT", await old.body(), {
        "X-Revision": old.headers()["x-revision"],
        "X-Replace": "1",
      })
    ).status(),
    403,
  );
  await e.locator(".person").first().click();
  await click(e, "Изменить");
  await e.getByLabel("Имя", { exact: true }).first().fill("Пётр");
  await click(e, "Сохранить");
  await e.getByText("Сохранено на сервере", { exact: true }).first().waitFor();
  assert.equal(
    (
      await call(e, path, "PUT", await old.body(), {
        "X-Revision": old.headers()["x-revision"],
      })
    ).status(),
    409,
  );
  assert.equal((await call(e, path, "DELETE")).status(), 403);
  await a.reload();
  await a.locator(".person").filter({ hasText: "Пётр" }).waitFor();
  assert.ok((await (await call(a, path)).body()).includes("sample.txt"));
  assert.equal(
    (
      await call(a, "users", "POST", { action: "disable", id: linked.id })
    ).status(),
    200,
  );
  assert.equal((await call(e, path)).status(), 401);
  await call(a, "users", "POST", { action: "enable", id: linked.id });
  const reset = await (
    await call(a, "users", "POST", { action: "reset", id: linked.id })
  ).json();
  assert.equal(
    (await call(e, "login", "POST", { login: loginName, password })).status(),
    401,
  );
  assert.equal((await call(e, "login", "POST", reset)).status(), 200);
  const current = await call(a, path);
  assert.equal(
    (
      await call(a, path, "PUT", await old.body(), {
        "X-Revision": current.headers()["x-revision"],
        "X-Replace": "1",
      })
    ).status(),
    200,
  );
  assert.equal((await call(e, path)).status(), 401);
  assert.ok(
    (await (await call(a, path + "/backup")).body()).equals(
      await current.body(),
    ),
  );
  await click(a, "Выйти");
  await a.getByLabel("Логин").waitFor();
  assert.equal((await call(a, path)).status(), 401);
  assert.deepEqual(errors, []);
  console.log(
    "Docker: вход, права, общие записи, файлы, конфликт сохранения и отключение проверены",
  );
} finally {
  await browser.close();
}
