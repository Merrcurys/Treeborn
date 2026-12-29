import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
const b = await launchBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 920 } });
  p.setDefaultTimeout(process.env.CI ? 30000 : 5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://tile.openstreetmap.org/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    }),
  );
  await p.goto("http://127.0.0.1:4173");
  await p.locator(".person").first().waitFor();
  const click = (name) => p.getByText(name, { exact: true }).first().click();
  assert(
    await p
      .locator(".person.portrait")
      .first()
      .evaluate(
        (c) =>
          c.querySelector("img").getBoundingClientRect().top <
          c.getBoundingClientRect().top,
      ),
  );
  if (process.env.TREEBORN_REVIEW && !process.argv[2]) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    await p.screenshot({
      path: "test-results/tree-light.png",
      animations: "disabled",
    });
  }
  await p.getByTitle("Тёмная тема").click();
  await p.reload();
  await p.locator(".dark .person").first().waitFor();
  if (process.env.TREEBORN_REVIEW && !process.argv[2]) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    await p.screenshot({
      path: "test-results/tree-dark.png",
      animations: "disabled",
    });
  }
  await p.getByTitle("Светлая тема").click();
  const example = {
    name: "calendar.ged",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(`0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Иван /Лесной/
1 BIRT
2 DATE 12 MAY 1980
2 PLAC Москва
1 FAMS @F1@
0 @I2@ INDI
1 NAME Вера /Лесная/
1 BIRT
2 DATE 20 JUN 1982
1 FAMS @F1@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
0 TRLR`),
  };
  await p.locator("input[hidden]").setInputFiles(process.argv[2] || example);
  await click("Заменить дерево");
  await p.locator(".overlay").waitFor({ state: "hidden" });
  await p.locator(".person").first().waitFor();
  await p.evaluate(() => {
    window.draws = 0;
    const c = document.querySelector("canvas").getContext("2d");
    const stroke = c.stroke.bind(c);
    c.stroke = (...args) => {
      window.draws++;
      stroke(...args);
    };
  });
  await p.mouse.move(350, 400);
  await p.mouse.down();
  await p.mouse.move(600, 450, { steps: 10 });
  await p.mouse.up();
  await p.mouse.wheel(0, -120);
  assert.equal(await p.evaluate(() => window.draws), 0);
  const transform = await p
    .locator(".world")
    .evaluate((el) => el.style.transform);
  await click("Календарь");
  await click("Список");
  const allEvents = await p.locator(".event").count();
  if (!process.argv[2]) assert.equal(allEvents, 2);
  await click("Кровные родственники");
  const bloodEvents = await p.locator(".event").count();
  assert.ok(bloodEvents <= allEvents);
  if (!process.argv[2]) assert.equal(bloodEvents, 1);
  await click("Карта");
  await p.waitForFunction(() =>
    document.querySelector(".mapgrid .leaflet-container"),
  );
  if (!process.argv[2]) await p.locator(".place").first().waitFor();
  await click("Статистика");
  assert.equal(p.context().pages().length, 1);
  const people = p.locator(".four strong").first();
  const total = Number(await people.innerText());
  assert.ok(total > 0);
  const checkChart = async (expected) => {
    assert.equal(Number(await p.locator(".ring b").innerText()), expected);
    assert.equal(
      await p.locator(".ring img").evaluate((img) => img.naturalWidth > 0),
      true,
    );
    const parts = await p.locator(".part b").allTextContents();
    assert.equal(
      parts.reduce((sum, n) => sum + Number(n), 0),
      expected,
    );
  };
  await checkChart(total);
  if (!process.argv[2]) {
    await p.locator(".record").first().click();
    await p.locator(".sheet").waitFor();
    await p.keyboard.press("Escape");
    assert.ok(await p.locator(".groups .line").count());
  }
  for (const t of ["Предки", "Население", "Имена", "Места", "Занятия", "Обзор"])
    await p.locator(".tabs").getByText(t, { exact: true }).click();
  await p.getByText("Кровные родственники", { exact: true }).click();
  const blood = Number(await people.innerText());
  await checkChart(blood);
  assert.ok(blood > 0 && blood <= total);
  if (!process.argv[2]) assert.ok(blood < total);
  await p.getByTitle("Дерево", { exact: true }).click();
  await p.locator(".person").first().waitFor();
  assert.equal(
    await p.locator(".world").evaluate((el) => el.style.transform),
    transform,
  );
  assert.deepEqual(errors, []);
  console.log("Темы, календарь, карта и статистика проверены");
} finally {
  await b.close();
  await server.close();
}
