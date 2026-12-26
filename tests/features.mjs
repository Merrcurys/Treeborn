import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4173 } });
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 920 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", console.error);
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
  await p.getByTitle("Тёмная тема").click();
  await p.reload();
  await p.locator(".dark .person").first().waitFor();
  await p.getByTitle("Светлая тема").click();
  if (process.argv[2]) {
    await p.locator("input[hidden]").setInputFiles(process.argv[2]);
    await click("Заменить дерево");
    await p.locator(".person").nth(115).waitFor();
  }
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
  console.log("all events", await p.locator(".event").count());
  await click("Кровные родственники");
  console.log("blood events", await p.locator(".event").count());
  await click("Карта");
  await p.waitForFunction(
    () => document.querySelector(".mapgrid .leaflet-container"),
  );
  console.log("places", await p.locator(".place").count());
  await click("Статистика");
  const stats = p;
  assert.equal(p.context().pages().length, 1);
  await stats.locator(".four strong").first().waitFor();
  console.log("stats", await stats.locator(".four strong").first().innerText());
  for (const t of ["Предки", "Население", "Имена", "Места", "Занятия", "Обзор"])
    await stats.locator(".tabs").getByText(t, { exact: true }).click();
  await stats.getByText("Кровные родственники", { exact: true }).click();
  console.log(
    "blood count",
    await stats.locator(".four strong").first().innerText(),
  );
  await p.getByTitle("Дерево", { exact: true }).click();
  await p.locator(".person").first().waitFor();
  assert.equal(
    await p.locator(".world").evaluate((el) => el.style.transform),
    transform,
  );
} finally {
  await b.close();
  await server.close();
}
