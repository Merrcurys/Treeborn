import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import init from "sql.js/dist/sql-wasm-inline.js";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4188, strictPort: true },
});
const b = await launchBrowser();
try {
  const page = await b.newPage({ viewport: { width: 1150, height: 770 } });
  page.setDefaultTimeout(process.env.CI ? 30000 : 15000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  await page.goto("http://127.0.0.1:4188");
  const wait = async (n) =>
    page.waitForFunction(
      (count) => document.querySelectorAll(".person").length === count,
      n,
    );
  await wait(14);
  const transfer = page.getByRole("button", { name: "Импорт и экспорт" });
  const imports = page.getByRole("group", { name: "Импорт", exact: true });
  const exports = page.getByRole("group", { name: "Экспорт", exact: true });
  await transfer.click();
  await imports.waitFor();
  assert.equal(await imports.getByRole("button").count(), 1);
  assert.equal(await exports.getByRole("button").count(), 6);
  assert.ok((await imports.boundingBox()).y < (await exports.boundingBox()).y);
  const chooser = page.waitForEvent("filechooser");
  await imports.getByRole("button", { name: /Открыть GEDCOM/ }).click();
  await chooser;
  await imports.waitFor({ state: "detached" });
  const pick = async (name, buffer) => {
    await page
      .locator("input[hidden]")
      .setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
    await page.locator("article table").waitFor();
  };
  const save = async (label) => {
    await page.getByTitle("Импорт и экспорт").click();
    const event = page.waitForEvent("download");
    await click(label);
    const file = await event;
    return readFile(await file.path());
  };
  const db = await save("База SQLite с файлами");
  assert.equal(db.slice(0, 15).toString(), "SQLite format 3");
  const input = Buffer.from(
    "0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n1 NAME A /One/\n1 NOTE Hello\n1 NOTE Again\n0 TRLR",
  );
  await pick("test.ged", input);
  await click("Заменить дерево");
  await wait(1);
  await page.reload();
  await wait(1);
  await pick("test.ged", input);
  await click("Объединить с текущим деревом");
  await page.locator("article select").selectOption("@I1@");
  await click("Объединить деревья");
  await page.locator("article").waitFor({ state: "detached" });
  await wait(1);
  const result = (await save("GEDCOM 7.0 без вложений")).toString();
  assert.match(result, /2 VERS 7\.0/);
  assert.equal(result.match(/^1 NOTE /gm).length, 2);
  await pick("test.sqlite", db);
  await click("Заменить дерево");
  await wait(14);
  assert.equal(await page.locator(".person img").count(), 14);
  await page.setViewportSize({ width: 360, height: 410 });
  await page.getByTitle("Тёмная тема").click();
  await transfer.click();
  const menu = page.locator(".menu.file");
  assert.ok(
    await menu.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return (
        box.left >= 0 &&
        box.right <= innerWidth &&
        box.bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth
      );
    }),
  );
  assert.equal(await imports.getByRole("button").count(), 2);
  await imports
    .getByRole("button", { name: "Восстановить резервную копию" })
    .click();
  await page.setViewportSize({ width: 1150, height: 770 });
  await click("Восстановить копию");
  await wait(1);
  await page.reload();
  await wait(1);
  const sample =
    "0 HEAD\n0 @I1@ INDI\n1 NAME Лев /Тестов/\n1 BURI\n2 PLAC Тестовое место\n2 SOUR @S1@\n0 @S1@ SOUR\n1 TITL Архив\n0 TRLR";
  await pick("sample.ged", Buffer.from(sample));
  await click("Заменить дерево");
  await page.getByText("Лев", { exact: false }).first().waitFor();
  const fixture = new (await init()).Database(
    await save("База SQLite с файлами"),
  );
  const person = JSON.parse(
    fixture.exec("SELECT data FROM people")[0].values[0][0],
  );
  assert.equal(person.sites.length, 1);
  person.sites = [];
  fixture.run("UPDATE people SET data=?", [JSON.stringify(person)]);
  const diagnose = async () => {
    await page.locator("input[hidden]").setInputFiles({
      name: "repair.sqlite",
      buffer: Buffer.from(fixture.export()),
      mimeType: "application/octet-stream",
    });
    await page.getByText("Проверка файла").waitFor();
    await page.getByText(/Захоронения — в описи 1, найдено 0/).waitFor();
    await page.getByText(/Лев.*Захоронение.*Тестовое место/).waitFor();
  };
  await diagnose();
  await click("Отмена");
  await wait(1);
  await diagnose();
  await click("Исправить и продолжить");
  await click("Открыть как новое дерево");
  await page.locator("article").waitFor({ state: "detached" });
  const repaired = (await save("GEDCOM 7.0 без вложений")).toString();
  assert.match(repaired, /1 BURI\r?\n2 PLAC Тестовое место/);
  assert.match(repaired, /2 SOUR @S1@/);
  const metadata = JSON.parse(
    fixture.exec("SELECT metadata FROM treeborn")[0].values[0][0],
  );
  metadata.inventory.Люди++;
  fixture.run("UPDATE treeborn SET metadata=?", [JSON.stringify(metadata)]);
  await diagnose();
  assert.equal(await page.getByText("Исправить и продолжить").count(), 0);
  await click("Отмена");
  fixture.close();
  assert.deepEqual(errors, []);
  console.log("SQLite, merge, GEDCOM 7 and backup UI OK");
} finally {
  await b.close();
  await server.close();
}
