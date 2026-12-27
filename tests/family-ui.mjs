import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4191, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(9500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (label) => p.getByText(label, { exact: true }).first().click();
  await p.goto("http://127.0.0.1:4191");
  await p.locator(".person").first().waitFor();
  const input =
    "0 @I1@ INDI\n1 NAME Олег /Осенний/\n1 SEX M\n0 @I2@ INDI\n1 SEX F\n0 @I3@ INDI\n1 NAME Марк /Осенний/\n1 SEX M\n0 @I4@ INDI\n1 NAME Матвей /Осенний/\n1 SEX M\n0 @F@ FAM\n1 WIFE @I2@\n1 HUSB @I1@\n1 CHIL @I3@\n1 CHIL @I4@\n0 TRLR";
  await p.locator("input[hidden]").setInputFiles({
    name: "test.ged",
    buffer: Buffer.from(input),
    mimeType: "application/octet-stream",
  });
  await click("Заменить дерево");
  const anonymous = p.locator(".person.anonymous");
  await anonymous.waitFor();
  assert.equal(
    await anonymous.locator("strong").innerText(),
    "Мать\nМарка и Матвея",
  );
  assert.equal(
    await anonymous.evaluate((n) => getComputedStyle(n).borderStyle),
    "dashed",
  );
  const father = p.locator(".person").filter({ hasText: "Олег" });
  assert.ok((await father.boundingBox()).x < (await anonymous.boundingBox()).x);
  const zoom = () => p.locator(".zoom").textContent();
  const z = await zoom();
  await p.mouse.move(640, 370);
  await p.mouse.wheel(2, -40);
  await p.waitForFunction(
    (old) => document.querySelector(".zoom").textContent !== old,
    z,
  );
  await p.keyboard.press("Control+0");
  assert.equal(await zoom(), z);
  for (const value of ["sex", "surname"]) {
    await click("Вид дерева");
    await p.getByLabel("Цвет линий").selectOption(value);
    await p.keyboard.press("Escape");
    const strokes = await p
      .locator(".edges g path[stroke]")
      .evaluateAll((nodes) => nodes.map((el) => el.getAttribute("stroke")));
    assert.ok(strokes.length >= 3);
    assert.equal(await p.locator(".edges [stroke-dasharray]").count(), 0);
    assert.ok(strokes.slice(2).every((s) => s === strokes[0]));
    if (value === "sex") assert.notEqual(strokes[0], strokes[1]);
  }
  await father.click();
  await click("Родственник");
  await p.getByLabel("Связь с персоной").selectOption("Супруги");
  await click("Женский");
  await click("Сохранить");
  await p.locator(".person.anonymous").nth(1).waitFor();
  await p.reload();
  const wife = p.locator(".person.anonymous").filter({ hasText: "Олега" });
  await wife.waitFor();
  assert.match(await wife.innerText(), /Жена\s+Олега/);
  await p.getByTitle("Импорт и экспорт", { exact: true }).click();
  const download = p.waitForEvent("download");
  await click("GEDCOM 7.0 без вложений");
  const text = await readFile(await (await download).path(), "utf8");
  assert.doesNotMatch(text, /Жена|Матвея|Мать/);
  assert.equal((text.match(/ INDI/g) || []).length, 5);
  await wife.click();
  await click("Изменить");
  await p.getByLabel("Имя", { exact: true }).fill("Ирина");
  const faith = p.getByLabel("Вероисповедание", { exact: true });
  await faith.fill("правос");
  await p.locator(".choices button").first().click();
  assert.equal(await faith.inputValue(), "Православие");
  await click("Сохранить");
  await p.locator(".person").filter({ hasText: "Ирина" }).waitFor();
  assert.equal(await anonymous.count(), 1);
  // Два прежних брака, у каждого супруга своя родительская ветвь.
  const secondMarriage = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Роман
1 SEX M
0 @I2@ INDI
1 NAME Виктор
1 SEX M
0 @I3@ INDI
1 NAME Дарья
1 SEX F
0 @I4@ INDI
1 NAME Максим
1 SEX M
0 @I5@ INDI
1 NAME Лидия
1 SEX F
0 @I6@ INDI
1 NAME Инна
0 @I7@ INDI
1 NAME Марина
0 @I8@ INDI
1 NAME Игнат
0 @I9@ INDI
1 NAME Борис
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I3@
1 CHIL @I1@
0 @F2@ FAM
1 HUSB @I4@
1 WIFE @I3@
1 CHIL @I6@
0 @F3@ FAM
1 HUSB @I2@
1 WIFE @I5@
1 CHIL @I7@
0 @F4@ FAM
1 HUSB @I8@
1 CHIL @I4@
0 @F5@ FAM
1 HUSB @I9@
1 CHIL @I5@
0 TRLR`;
  await p.locator("input[hidden]").setInputFiles({
    name: "branches.ged",
    buffer: Buffer.from(secondMarriage),
    mimeType: "application/octet-stream",
  });
  await click("Заменить дерево");
  const card = (name) => p.locator(".node").filter({ hasText: name });
  const branch = (name) => card(name).locator(".branch-toggle");
  await card("Роман").waitFor();
  const scope = async (mode) => {
    await click("Вид дерева");
    await p.getByLabel("Отображение").selectOption(mode);
    await p.keyboard.press("Escape");
  };
  await scope("compact");
  assert.equal(await p.locator(".person").count(), 7);
  assert.equal(await p.locator(".branch-toggle").count(), 2);
  const position = await card("Максим").boundingBox();
  await branch("Максим").click();
  await p.getByRole("button", { name: "Развернуть", exact: true }).click();
  await card("Игнат").waitFor();
  assert.equal(await card("Борис").count(), 0);
  assert.equal(await card("Роман").locator("em").innerText(), "Я");
  const after = await card("Максим").boundingBox();
  assert.ok(
    Math.abs(position.x - after.x) < 2 && Math.abs(position.y - after.y) < 2,
  );
  await branch("Максим").click();
  assert.equal(await card("Игнат").count(), 0);
  await branch("Максим").click();
  await p.getByRole("button", { name: "Открыть", exact: true }).click();
  assert.equal(await card("Максим").locator("em").innerText(), "Я");
  await card("Игнат").waitFor();
  await p.reload();
  await card("Максим").waitFor();
  assert.equal(await card("Максим").locator("em").innerText(), "Я");
  for (const mode of ["direct", "children"]) {
    await scope(mode);
    await branch("Максим").waitFor();
    assert.equal(await card("Дарья").count(), 0);
  }
  await scope("all");
  assert.equal(await p.locator(".person").count(), 9);
  assert.equal(await p.locator(".branch-toggle").count(), 0);
  console.log("Сокращённый вид, раскрытие и смена корня проверены");
  assert.deepEqual(errors, []);
  console.log("Пунктирные карточки, линии, прокрутка и списки проверены");
} finally {
  await browser.close();
  await server.close();
}
