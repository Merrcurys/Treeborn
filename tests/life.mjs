import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4195, strictPort: true },
});
const b = await launchBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(process.env.CI ? 30000 : 18000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const click = (name) => p.getByText(name, { exact: true }).first().click();
  const nav = (name) => p.getByTitle(name, { exact: true }).first().click();
  const save = async (label) => {
    await nav("Импорт и экспорт");
    const event = p.waitForEvent("download");
    await click(label);
    const file = await event;
    return readFile(await file.path());
  };
  await p.goto("http://127.0.0.1:4195");
  await p.locator(".person").first().waitFor();
  const world = () => p.locator(".world").evaluate((el) => el.style.transform);
  const before = await world();
  await p.evaluate(() =>
    window.getSelection().selectAllChildren(document.querySelector(".heading")),
  );
  const card = await p.locator(".person").first().boundingBox();
  await p.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await p.mouse.down();
  await p.mouse.move(card.x + 110, card.y + 120, { steps: 10 });
  await p.mouse.up();
  assert.notEqual(before, await world());
  assert.equal(await p.locator("article").count(), 0);
  const percent = await p.locator(".zoom").textContent();
  await p.locator(".canvas").dispatchEvent("wheel", {
    ctrlKey: true,
    deltaY: -24,
    clientX: 480,
    clientY: 440,
  });
  assert.notEqual(percent, await p.locator(".zoom").textContent());
  await nav("Фотографии");
  await p.locator(".collection img").first().waitFor();
  assert.equal(await p.locator("article").count(), 0);
  await nav("Документы");
  await p.getByText("Здесь пока нет файлов.", { exact: false }).waitFor();
  assert.equal(await p.locator(".archive .asset, .archive .folder").count(), 0);
  await nav("Дерево");
  for (const format of ["PNG", "JPEG"]) {
    const bytes = await save("Дерево в " + format);
    assert.equal(bytes[0], format === "PNG" ? 137 : 255);
    assert.ok(bytes.length > 10000);
  }
  const input = Buffer.from(
    "0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n1 NAME Иван Павлович /Примеров/\n1 SEX X\n1 RESI\n2 DATE FROM 1979\n1 EDUC Школа\n2 DATE BET 1950 AND 1959\n1 BIRT\n2 DATE 15 MAR 1991\n2 NOTE Test\n1 DEAT\n2 DATE 10 MAR 1990\n1 NOTE Hello\n1 SNOTE @N1@\n0 @N1@ SNOTE Shared\n1 TRAN Translation\n2 LANG en\n0 @S1@ SOUR\n1 TITL Архив\n0 TRLR",
  );
  await p.locator("input[hidden]").setInputFiles({
    name: "test.ged",
    buffer: input,
    mimeType: "application/octet-stream",
  });
  await click("Заменить дерево");
  await p.waitForFunction(
    () => document.querySelectorAll(".person").length === 1,
  );
  // Сравниваем пиксели сохранённой карточки с лентой на экране.
  // Для одного человека экспорт идёт в масштабе 2:1, со сдвигом на 12 px вниз.
  async function checkRibbon(format, dark, visible = true) {
    const bytes = await save("Дерево в " + format);
    const color = dark ? [150, 164, 159] : [72, 67, 63];
    const samples = await p.locator(".person").evaluate(
      async (card, { data, color }) => {
        const img = await createImageBitmap(new Blob([data]));
        const ctx = document.createElement("canvas").getContext("2d");
        const x = img.width / 2 - card.offsetWidth + 4;
        const y = img.height / 2 + 24 - card.offsetHeight + 4;
        ctx.drawImage(img, -x, -y);
        img.close();
        const path = card.querySelector(".ribbon path");
        const matches = (i, j) => {
          const pixel = ctx.getImageData(i * 2, j * 2, 1, 1).data;
          // Допуск на сжатие JPEG.
          return color.every((c, k) => Math.abs(pixel[k] - c) < 18);
        };
        return {
          fill: path && getComputedStyle(path).fill,
          band: [1, 6, 12, 17, 22].map((i) => matches(i, 23 - i)),
          outside: [matches(9, 9), matches(15, 15)],
        };
      },
      { data: new Uint8Array(bytes), color },
    );
    assert.equal(
      samples.fill,
      visible ? "rgb(" + color.join(", ") + ")" : null,
    );
    assert.deepEqual(samples.band, Array(5).fill(visible), format);
    assert.deepEqual(samples.outside, [false, false], format);
  }
  for (const format of ["PNG", "JPEG"]) await checkRibbon(format, false);
  await nav("Тёмная тема");
  await click("Вид дерева");
  await p.getByLabel("Горизонтальный вид карточки").check();
  await p.keyboard.press("Escape");
  for (const format of ["PNG", "JPEG"]) await checkRibbon(format, true);
  await click("Вид дерева");
  const ribbon = p.getByLabel("Ленточка для тех, кто уже не с нами");
  await ribbon.uncheck();
  await p.keyboard.press("Escape");
  await checkRibbon("PNG", true, false);
  await click("Вид дерева");
  await ribbon.check();
  await p.getByLabel("Горизонтальный вид карточки").uncheck();
  await p.keyboard.press("Escape");
  await nav("Светлая тема");
  await nav("Проблемы");
  await p.locator(".issue").first().click();
  await p
    .locator("article")
    .getByText("15.03.1991", { exact: false })
    .first()
    .waitFor();
  const sheet = p.locator("article.sheet");
  const button = (name) => sheet.getByRole("button", { name, exact: true });
  const tab = (name) => button(name).click();
  assert.match(await sheet.innerText(), /Между 1950 и 1959/);
  assert.match(await sheet.innerText(), /С 1979/);
  assert.doesNotMatch(await sheet.innerText(), /BET|FROM/);
  await tab("Заметки");
  assert.match(await sheet.innerText(), /Shared/);
  await tab("Источники");
  await click("События, заметки и источники GEDCOM");
  assert.ok((await p.locator("article").innerText()).includes("Translation"));
  await click("Изменить");
  await sheet.getByLabel("Источник из дерева").selectOption("@S1@");
  await tab("Добавить ссылку");
  await tab("Обзор");
  assert.equal(await button("Неизвестно").getAttribute("aria-pressed"), "true");
  assert.deepEqual(await sheet.locator("fieldset button").allTextContents(), [
    "Мужской",
    "Женский",
    "Неизвестно",
  ]);
  const field = (name) => sheet.getByLabel(name, { exact: true });
  assert.equal(await field("Имя").inputValue(), "Иван");
  assert.equal(await field("Отчество").inputValue(), "Павлович");
  await field("Отчество").fill("Семёнович");
  assert.equal(await p.getByLabel("Дата рождения").inputValue(), "15.03.1991");
  await p.getByLabel("Дата смерти").fill("01.02.2020");
  await p.getByLabel("Обиходное имя").fill("Test");
  await p.getByLabel("Вероисповедание").fill("Ислам");
  await p.getByLabel("Внебрачный ребёнок").check();
  await p.getByLabel("Конфиденциальная персона").check();
  await p.getByRole("textbox", { name: "Профессия" }).fill("Пилот");
  await tab("Заметки");
  await click("Добавить заметку");
  await p.getByLabel("Дополнительная заметка").first().fill("Текст");
  await tab("События");
  const dates = sheet.locator(".fact").getByLabel("Дата");
  assert.equal(await dates.first().inputValue(), "С 1979");
  assert.equal(await dates.nth(1).inputValue(), "Между 1950 и 1959");
  await dates.first().fill("С 1979 по 1986");
  await p.locator("article select").last().selectOption("EDUC:ВУЗ");
  await click("Добавить событие");
  await p.locator(".fact").last().getByLabel("Сведения").fill("Университет");
  await p.locator(".fact").last().getByLabel("Дата").fill("01.09.2010");
  await click("Сохранить");
  await p.locator("article").waitFor({ state: "detached" });
  assert.equal(await p.locator(".issue").count(), 0);
  await nav("Календарь");
  await p.locator(".grid").waitFor();
  await p.getByLabel("Месяц", { exact: true }).selectOption("3");
  await p.locator(".day .event").first().click();
  await p.locator(".timeline").waitFor();
  await tab("События");
  assert.match(
    await p
      .locator(".timeline li")
      .filter({ hasText: "Университет" })
      .innerText(),
    /19 лет/,
  );
  assert.match(await p.locator(".timeline").innerText(), /01\.09\.2010/);
  assert.match(await sheet.innerText(), /С 1979 по 1986/);
  await tab("Обзор");
  await tab("Изменить");
  assert.equal(await field("Отчество").inputValue(), "Семёнович");
  await tab("Женский");
  await field("Имя").fill("Другое");
  await tab("Отмена");
  assert.match(await sheet.innerText(), /Иван Семёнович/);
  await p.keyboard.press("Escape");
  await click("Список");
  assert.equal(await p.locator(".event").count(), 2);
  const ged = (await save("GEDCOM 7.0 без вложений")).toString();
  for (const s of [
    "1 NAME Иван Семёнович /Примеров/",
    "2 _PATR Семёнович",
    "1 SEX X",
    "1 SOUR @S1@",
    "2 DATE FROM 1979 TO 1986",
    "2 DATE BET 1950 AND 1959",
    "1 RELI Ислам",
    "2 NICK Test",
    "1 _ILLEGITIMATE Y",
    "1 RESN CONFIDENTIAL",
    "1 OCCU Пилот",
    "1 EDUC Университет",
    "2 TYPE ВУЗ",
    "2 DATE 1 SEP 2010",
    "2 DATE 1 FEB 2020",
    "1 NOTE Текст",
    "2 NOTE Test",
    "1 SNOTE @N1@",
    "1 TRAN Translation",
  ])
    assert.ok(ged.includes(s), s);
  await nav("Дерево");
  await p.locator("input[hidden]").setInputFiles({
    name: "dates.ged",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      "0 @I1@ INDI\n1 NAME Вера Александровна /Летова/\n2 SURN Летова\n2 _MARNM Полевая\n1 BIRT\n2 DATE ABT 1899\n1 DEAT Y\n0 @I2@ INDI\n1 NAME Люба /Тестова/\n1 DEAT Y\n0 TRLR",
    ),
  });
  await click("Заменить дерево");
  const dated = p.locator(".person").filter({ hasText: "Полевая" });
  const empty = p.locator(".person").filter({ hasText: "Тестова" });
  await dated.waitFor();
  assert.equal(await empty.locator("small").count(), 0);
  assert.doesNotMatch(await empty.getAttribute("title"), /\?|неизвестны/);
  assert.equal(
    await dated.locator("strong + i.maiden").innerText(),
    "(Летова)",
  );
  assert.equal(
    await dated.locator(".maiden + small").innerText(),
    "Около 1899",
  );
  assert.equal(
    await dated
      .locator(".maiden")
      .evaluate((el) => getComputedStyle(el).fontStyle),
    "italic",
  );
  const surnameFits = () =>
    dated
      .locator(".maiden")
      .evaluate(
        (el) =>
          el.clientHeight >= 14 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollHeight <= el.clientHeight + 1,
      );
  assert.ok(await surnameFits());
  await empty.click();
  assert.doesNotMatch(await sheet.innerText(), /\? *[–-] *\?|Без даты/);
  await p.keyboard.press("Escape");
  await dated.click();
  assert.equal(await sheet.locator(".name i.maiden").innerText(), "(Летова)");
  await tab("Изменить");
  assert.equal(await field("Дата рождения").inputValue(), "Около 1899");
  await field("Дата рождения").fill("ABT 1899");
  await tab("Сохранить");
  await p.getByText("Сохранено локально").first().waitFor();
  await p.reload();
  assert.equal(await dated.locator("small").innerText(), "ABT 1899");
  await click("Вид дерева");
  await p.getByLabel("Показывать девичью фамилию").uncheck();
  assert.equal(await dated.locator(".maiden").count(), 0);
  await p.getByLabel("Показывать девичью фамилию").check();
  await p.getByLabel("Горизонтальный вид карточки").check();
  await p.keyboard.press("Escape");
  assert.ok(await surnameFits());
  assert.ok(
    await dated.evaluate((el) => {
      const surname = el.querySelector(".maiden").getBoundingClientRect();
      const date = el.querySelector("small").getBoundingClientRect();
      return (
        surname.top >=
          el.querySelector("strong").getBoundingClientRect().bottom - 0.1 &&
        surname.bottom <= date.top + 0.1 &&
        date.bottom <= el.getBoundingClientRect().bottom
      );
    }),
  );
  assert.deepEqual(errors, []);
  console.log("gestures, archive, dates, timeline, calendar and notes OK");
} finally {
  await b.close();
  await server.close();
}
