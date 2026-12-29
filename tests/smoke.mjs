import { launchBrowser } from "./browser.mjs";
import assert from "node:assert/strict";
import { preview } from "vite";
const browser = await launchBrowser();
const server = await preview({ preview: { host: "127.0.0.1", port: 4173 } });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 840 },
  });
  page.setDefaultTimeout(process.env.CI ? 30000 : 6000);
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.goto("http://127.0.0.1:4173");
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  const count = async (n) => {
    await page
      .locator(".person")
      .nth(n - 1)
      .waitFor();
    assert.equal(await page.locator(".person").count(), n);
  };
  await count(14);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator(".memorial").count(), 4);
  const card = page.locator(".person").filter({ hasText: "Алексей" });
  const box = await card.boundingBox();
  assert(Math.abs(box.width - box.height) < 0.01);
  assert.equal(await card.locator("em").innerText(), "Я");
  await click("Вид дерева");
  await page.locator(".view select").first().selectOption("I12");
  assert.equal(await card.locator("em").innerText(), "Отец");
  await page
    .getByText("Сохранено локально", { exact: true })
    .first()
    .waitFor({ state: "attached" });
  await page.reload();
  await count(14);
  assert.equal(await card.locator("em").innerText(), "Отец");
  await card.click();
  const profile = page.locator("article.sheet");
  const section = (name) =>
    profile.getByRole("button", { name, exact: true }).click();
  await section("Семья");
  assert.ok(await profile.locator(".relative").count());
  await profile.locator(".relative").first().click();
  assert.ok(await profile.locator(".timeline").isVisible());
  await page.keyboard.press("Escape");
  await page.getByTitle("Тёмная тема").first().click();
  await card.click();
  await section("Изменить");
  await page.setViewportSize({ width: 390, height: 700 });
  for (const name of [
    "Семья",
    "Источники",
    "Факты",
    "Хронология",
    "Файлы",
    "Заметки",
    "События",
    "Обзор",
  ]) {
    await section(name);
    assert.ok(
      await profile
        .locator(".body")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      name,
    );
    assert.ok(
      await profile.getByRole("button", { name: "Сохранить" }).isVisible(),
    );
  }
  await section("Отмена");
  await page.setViewportSize({ width: 1366, height: 840 });
  await click("Считать родство от этого человека");
  await page.getByTitle("Светлая тема").first().click();
  assert.equal(await card.locator("em").innerText(), "Я");
  await page.locator(".selected .add").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Сын", exact: true })
    .click();
  await page.getByLabel("Имя", { exact: true }).fill("Тест");
  await page.getByLabel("Отчество", { exact: true }).fill("Тестович");
  await click("Файлы");
  await page.locator("article input[type=file]").setInputFiles({
    name: "doc.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("test"),
  });
  await click("Обзор");
  assert.equal(
    await page.getByLabel("Отчество", { exact: true }).inputValue(),
    "Тестович",
  );
  await page.getByLabel("Человек умер, дата неизвестна").check();
  await click("Сохранить");
  await count(15);
  await page.getByText("Сохранено локально").waitFor();
  await page.reload();
  await count(15);
  for (const [label, ext] of [
    ["ZIP со всеми файлами", "zip"],
    ["GEDCOM 5.5.1 без вложений", "ged"],
  ]) {
    await click("Импорт и экспорт");
    const event = page.waitForEvent("download");
    await click(label);
    const file = await event;
    await page.locator("input[hidden]").setInputFiles({
      name: "test." + ext,
      mimeType: "application/octet-stream",
      buffer: await (
        await import("node:fs/promises")
      ).readFile(await file.path()),
    });
    await click("Заменить дерево");
    await count(15);
    assert.equal(await page.locator(".memorial").count(), 5);
    assert.equal(await page.locator(".heart").count(), 5);
    assert.equal(
      await page.locator(".person img").count(),
      ext === "zip" ? 14 : 0,
    );
    await click("Документы");
    await click("Все файлы");
    assert.equal(
      await page.getByText("doc.txt").count(),
      ext === "zip" ? 1 : 0,
    );
    await page.keyboard.press("Escape");
    console.log(ext, "ok");
  }
} finally {
  await browser.close();
  await server.close();
}
