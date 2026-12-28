import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4191, strictPort: true },
});
const browser = await launchBrowser();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(process.env.CI ? 30000 : 9500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (label) => p.getByText(label, { exact: true }).first().click();
  const chooser = p.getByRole("dialog", { name: "Добавить родственника" });
  const choice = (name) => chooser.getByRole("button", { name, exact: true });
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
  await choice("Жена или партнёрша").click();
  assert.equal(await p.getByLabel("Связь с персоной").inputValue(), "Супруги");
  await click("Сохранить");
  await p.locator(".person.anonymous").nth(1).waitFor();
  await p
    .getByText("Сохранено локально", { exact: true })
    .first()
    .waitFor({ state: "attached" });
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
  await p
    .getByText("Сохранено локально", { exact: true })
    .first()
    .waitFor({ state: "attached" });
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
  const parentsGed = `0 @I1@ INDI
1 NAME Андрей /Тестов/
1 SEX M
0 @I2@ INDI
1 NAME Олег /Тестов/
1 SEX M
0 @I3@ INDI
1 NAME Глеб /Тестов/
1 SEX M
0 @F1@ FAM
1 HUSB @I1@
1 CHIL @I2@
1 CHIL @I3@
0 TRLR`;
  await p.locator("input[hidden]").setInputFiles({
    name: "parents.ged",
    buffer: Buffer.from(parentsGed),
    mimeType: "application/octet-stream",
  });
  await click("Заменить дерево");
  const field = (label) => p.getByLabel(label, { exact: true });
  const sheet = p.locator("article.sheet");
  const save = async () => {
    await click("Сохранить");
    await sheet.waitFor({ state: "detached" });
    await p
      .getByText("Сохранено локально", { exact: true })
      .first()
      .waitFor({ state: "attached" });
  };
  await card("Олег").locator(".person").click();
  await click("Родственник");
  await chooser.waitFor();
  assert.equal(await choice("Отец").count(), 0);
  assert.match(await chooser.innerText(), /Олег/);
  await choice("Мать").click();
  assert.equal(await p.getByLabel("Связь с персоной").inputValue(), "Родитель");
  const spouse = p.locator("select").filter({
    has: p.locator("option", { hasText: "Не связывать как супругов" }),
  });
  assert.equal(await spouse.inputValue(), "");
  await spouse.selectOption({ index: 1 });
  assert.equal(await field("Фамилия").inputValue(), "Тестова");
  await field("Имя").fill("Вера");
  await field("Фамилия").fill("Летова");
  await save();
  await p.reload();
  await card("Вера").locator(".person").click();
  await click("Семья");
  assert.match(await sheet.innerText(), /Андрей/);
  assert.match(await sheet.innerText(), /Олег/);
  assert.doesNotMatch(await sheet.innerText(), /Глеб/);
  await sheet
    .locator(".block")
    .filter({ hasText: "Дети" })
    .getByText("Добавить")
    .click();
  await choice("Сын").click();
  assert.equal(await field("Фамилия").inputValue(), "Тестов");
  assert.equal(await field("Отчество").inputValue(), "Андреевич");
  assert.equal(await field("Девичья фамилия").inputValue(), "");
  await click("Женский");
  assert.equal(await field("Фамилия").inputValue(), "Тестова");
  assert.equal(await field("Отчество").inputValue(), "Андреевна");
  assert.equal(await field("Девичья фамилия").inputValue(), "Тестова");
  await field("Фамилия").fill("Лунная");
  const auto = p.getByLabel("Подставлять фамилию и отчество");
  await auto.uncheck();
  assert.equal(await field("Фамилия").inputValue(), "Лунная");
  assert.equal(await field("Отчество").inputValue(), "");
  assert.equal(await field("Девичья фамилия").inputValue(), "");
  await auto.check();
  await p.getByLabel("Второй родитель").selectOption("");
  assert.equal(await field("Фамилия").inputValue(), "Лунная");
  assert.equal(await field("Девичья фамилия").inputValue(), "Летова");
  assert.equal(await field("Отчество").inputValue(), "");
  await p.getByLabel("Второй родитель").selectOption({ index: 1 });
  await field("Имя").fill("Нина");
  await save();
  await card("Нина").waitFor();
  assert.match(await card("Нина").innerText(), /Лунная/);
  await card("Глеб").locator(".person").click();
  await click("Родственник");
  await choice("Мать").click();
  await field("Имя").fill("Мария");
  await save();
  await p.reload();
  await card("Глеб").locator(".person").click();
  await click("Семья");
  const parents = sheet.locator(".block").filter({ hasText: "Родители" });
  assert.match(await parents.innerText(), /Андрей/);
  assert.match(await parents.innerText(), /Мария/);
  assert.doesNotMatch(await parents.innerText(), /Добавить/);
  await parents.getByText(/Мария/).click();
  await click("Семья");
  assert.doesNotMatch(await sheet.innerText(), /Андрей/);
  console.log(
    "Проверены автоподстановка, ручные правки и выбор супруга при добавлении родителя",
  );
  await p.keyboard.press("Escape");
  await p.locator("input[hidden]").setInputFiles({
    name: "single.ged",
    buffer: Buffer.from("0 @I1@ INDI\n1 NAME Артём /Летов/\n1 SEX M\n0 TRLR"),
    mimeType: "application/octet-stream",
  });
  await click("Заменить дерево");
  const add = card("Артём").getByTitle("Добавить родственника");
  await add.click();
  await chooser.waitFor();
  assert.equal(await sheet.count(), 0);
  for (const role of [
    "Отец",
    "Мать",
    "Сестра",
    "Брат",
    "Сын",
    "Дочь",
    "Жена или партнёрша",
  ])
    assert.equal(await choice(role).count(), 1);
  assert.equal(await choice("Приёмный сын").count(), 0);
  await choice("Отмена").click();
  assert.equal(await p.locator(".person").count(), 1);
  await add.click();
  await choice("Сестра").click();
  assert.equal(
    await p.getByLabel("Связь с персоной").inputValue(),
    "Брат или сестра",
  );
  assert.equal(await field("Фамилия").inputValue(), "Летова");
  await field("Имя").fill("Лада");
  await save();
  await p.reload();
  await card("Лада").waitFor();
  assert.equal(await card("Лада").locator("em").innerText(), "Сестра");
  assert.equal(await p.locator(".person").count(), 2);
  assert.equal(await p.locator(".heart").count(), 0);
  assert.ok((await p.locator(".edges path").count()) > 0);
  await p.setViewportSize({ width: 390, height: 700 });
  await p.getByTitle("Тёмная тема").click();
  await add.click();
  await choice("Ещё").click();
  assert.ok(
    await chooser.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  for (const role of [
    "Приёмная мать",
    "Приёмный отец",
    "Приёмный сын",
    "Приёмная дочь",
  ])
    assert.equal(await choice(role).count(), 1);
  await choice("Приёмная дочь").click();
  assert.equal(
    await p.getByLabel("Связь с персоной").inputValue(),
    "Приёмный ребёнок",
  );
  assert.equal(
    await sheet
      .getByRole("button", { name: "Женский" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await field("Имя").fill("Таисия");
  await save();
  await p.reload();
  await card("Таисия").waitFor();
  assert.equal(await card("Таисия").locator("em").innerText(), "Приёмная дочь");
  await card("Таисия").locator(".person").click();
  await click("Семья");
  assert.match(await sheet.innerText(), /Приёмный отец/);
  console.log(
    "Проверены выбор родства, отмена, братья и сёстры без родителей и приёмная семья",
  );
  assert.deepEqual(errors, []);
  console.log("Пунктирные карточки, линии, прокрутка и списки проверены");
} finally {
  await browser.close();
  await server.close();
}
