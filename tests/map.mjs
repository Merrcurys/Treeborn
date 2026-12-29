import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const file = process.argv[2];
const buffer = file
  ? await readFile(file)
  : Buffer.from(
      "0 @I1@ INDI\n1 NAME Test /Example/\n1 BIRT\n2 DATE 1810\n2 PLAC Москва\n1 BURI\n2 PLAC Cemetery\n0 @I2@ INDI\n1 NAME Test /Two/\n0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 DATE " +
        new Date().getFullYear() +
        "\n2 PLAC Омск\n3 MAP\n4 LATI S20\n4 LONG W40\n0 TRLR\n",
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
  const layers = page.getByLabel("Исторические границы");
  const years = await layers
    .locator("option:enabled")
    .evaluateAll((options) => options.map((o) => Number(o.value)));
  assert.deepEqual(
    years,
    [
      1650, 1700, 1715, 1783, 1800, 1815, 1871, 1872, 1873, 1878, 1879, 1880,
      1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010, 2012,
    ],
  );
  for (const year of years) {
    const response = page.waitForResponse((r) =>
      r.url().endsWith(year + ".geojson"),
    );
    await layers.selectOption(String(year));
    assert.equal((await (await response).json()).type, "FeatureCollection");
    await page.locator(".leaflet-overlay-pane canvas").waitFor();
  }
  if (!file) {
    const period = page.getByLabel("Период событий");
    await period.selectOption({ label: "Только события этой эпохи" });
    assert.equal(await page.locator(".place").count(), 0);
    await click("Современная карта · " + new Date().getFullYear());
    await page.locator(".family-pin").first().waitFor();
    assert.equal(await page.locator(".family-pin").count(), 1);
    assert.match(await page.locator(".place").innerText(), /Омск/);
    await period.selectOption({ label: "Все события" });
    assert.equal(await page.locator(".place").count(), expected);
    await period.selectOption({ label: "Только события этой эпохи" });
    await layers.selectOption("1800");
    assert.equal(await page.locator(".place").count(), 0);
    await layers.selectOption("1815");
    await page.locator(".family-pin").first().waitFor();
    assert.equal(await page.locator(".place").count(), 1);
    await period.selectOption({ label: "Все события" });
    assert.equal(await page.locator(".place").count(), expected);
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
