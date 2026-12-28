import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const file = process.argv[2];
const buffer = file
  ? await readFile(file)
  : Buffer.from(
      "0 @I1@ INDI\n1 NAME Test /Example/\n1 BIRT\n2 DATE 1800\n2 PLAC Москва\n1 BURI\n2 PLAC Cemetery\n0 @I2@ INDI\n1 NAME Test /Two/\n0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 PLAC Омск\n3 MAP\n4 LATI S20\n4 LONG W40\n0 TRLR\n",
    );
const count = (str, re) => [...str.matchAll(re)].length;
const expected = count(buffer.toString(), /^2 PLAC /gm);
const server = await preview({
  preview: { host: "127.0.0.1", port: 4185, strictPort: true },
});
const browser = await launchBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(process.env.CI ? 30000 : 15000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e.message);
  });
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  await page.goto("http://127.0.0.1:4185");
  await page.locator(".person").first().waitFor();
  await page.locator("input[hidden]").setInputFiles({
    name: "example.ged",
    mimeType: "application/octet-stream",
    buffer,
  });
  await click("Заменить дерево");
  await page.waitForFunction(
    (n) => document.querySelectorAll(".person").length === n,
    count(buffer.toString(), /^0 @.*@ INDI/gm),
  );
  await click("Карта");
  assert.equal(
    await page
      .getByRole("button", {
        name: "Современная карта · " + new Date().getFullYear(),
      })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.locator(".family-pin").first().waitFor();
  if (!file) assert.equal(await page.locator(".family-pin").count(), 2);
  assert.equal(await page.locator(".place").count(), expected);
  for (const year of [1800, 1900]) {
    const response = page.waitForResponse((r) =>
      r.url().endsWith(year + ".geojson"),
    );
    await click(String(year));
    assert.ok((await response).ok());
    await page.locator(".leaflet-overlay-pane canvas").waitFor();
  }
  await page.locator(".leaflet-control-zoom-in").click();
  await page.getByLabel("Тип события").selectOption("BURI");
  await page.locator(".place").first().waitFor();
  await click("Уточнить место");
  await page.locator(".canvas").click({ position: { x: 260, y: 210 } });
  await page.locator(".draft-pin").waitFor();
  await click("Сохранить");
  await page
    .getByText("Сохранено локально")
    .first()
    .waitFor({ state: "attached", timeout: 2000 })
    .catch(() => {});
  await page.reload();
  await page.locator(".person").first().waitFor();
  await click("Карта");
  assert.equal(
    await page
      .getByRole("button", {
        name: "Современная карта · " + new Date().getFullYear(),
      })
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.getByLabel("Тип события").selectOption("BURI");
  await page
    .locator(".place small")
    .filter({ hasText: "Точка" })
    .first()
    .waitFor();
  await click("Добавить место");
  await page.locator(".panel select").last().selectOption("EDUC");
  await page.getByPlaceholder("Город, адрес или кладбище").fill("School");
  await page.locator(".canvas").click({ position: { x: 310, y: 310 } });
  await click("Сохранить");
  await page.locator(".place").nth(expected).waitFor({ state: "attached" });
  await click("Дерево");
  await click("Импорт и экспорт");
  const event = page.waitForEvent("download");
  await click("GEDCOM 5.5.1 без вложений");
  const output = await readFile(await (await event).path(), "utf8");
  assert.equal(count(output, /^2 PLAC /gm), expected + 1);
  assert.equal(
    count(output, /^4 LATI /gm),
    count(buffer.toString(), /^4 LATI /gm) + 2,
  );
  if (!file) assert.match(output, /4 LATI S20\r\n4 LONG W40/);
  assert.deepEqual(errors, []);
  console.log("Map persistence and GEDCOM OK");
} finally {
  await browser.close();
  await server.close();
}
