import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4218, strictPort: true },
});
const b = await launchBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 910 } });
  p.setDefaultTimeout(process.env.CI ? 30000 : 9000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.goto("http://127.0.0.1:4218");
  const person = p.locator(".person").filter({ hasText: "Алексей" }).first();
  const sheet = p.locator("article.sheet");
  const button = (name) =>
    sheet.getByRole("button", { name, exact: true }).click();
  const field = (name) => sheet.getByLabel(name, { exact: true }).first();
  const fold = (name) =>
    sheet.locator("summary").filter({ hasText: name }).first().click();
  await person.click();
  await button("Изменить");
  await field("Биография").fill("Жил у реки");
  await fold("Другие имена");
  await button("Добавить имя");
  await field("Вариант имени").fill("Алексий /Волков/");
  await button("Факты");
  await field("Факт").selectOption("FACT:Группа крови");
  await button("Добавить факт");
  await field("Сведения").fill("AB");
  await button("Источники");
  await button("Создать источник");
  await field("Название источника").fill("Метрическая книга");
  await field("Архив").fill("Областной архив");
  await field("Фонд").fill("32");
  await button("События");
  await field("Событие").selectOption("EVEN:Мобилизация");
  await button("Добавить событие");
  const card = sheet.locator(".fact").filter({ hasText: "Мобилизация" }).last();
  await card.getByLabel("Дата", { exact: true }).fill("12.03.2010");
  await card
    .locator("summary")
    .filter({ hasText: "Подробности события" })
    .click();
  await field("Причина").fill("Призыв");
  await field("Источник события").selectOption({ index: 1 });
  await button("Добавить ссылку");
  const file = field("Файл карточки");
  await file.selectOption({ index: 1 });
  const fileName = (await file.locator("option:checked").textContent()).trim();
  assert.ok(fileName);
  await button("Привязать файл");
  await button("Хронология");
  assert.match(await sheet.innerText(), /Мобилизация/);
  await button("Семья");
  await field("Человек").selectOption({ index: 1 });
  await field("Роль").fill("Опекун");
  await button("Связать");
  await button("Заметки");
  await button("Создать общую заметку");
  await field("Общая заметка").fill("Общая история");
  await fold("Связать с другими людьми");
  await sheet.locator(".people-list input").first().check();
  await button("Сохранить");
  await sheet.waitFor({ state: "detached" });
  await p.getByText("Сохранено локально", { exact: true }).first().waitFor();
  await p.reload();
  await person.click();
  assert.match(await sheet.innerText(), /Жил у реки/);
  await button("Семья");
  assert.match(await sheet.innerText(), /Опекун/);
  await button("Факты");
  assert.match(await sheet.innerText(), /AB/);
  await button("Заметки");
  assert.match(await sheet.innerText(), /Общая история/);
  await button("Изменить");
  await field("Общая заметка").fill("Отменённая правка");
  await button("Отмена");
  await button("Заметки");
  assert.match(await sheet.innerText(), /Общая история/);
  await button("События");
  await card
    .locator("summary")
    .filter({ hasText: "Подробности события" })
    .click();
  // Svelte монтирует содержимое после события toggle, уже после клика.
  const details = card.locator("details[open] > .stacked").first();
  await details.waitFor({ state: "visible" });
  const text = await details.innerText();
  assert.match(text, /Призыв/);
  assert.match(text, /Метрическая книга/);
  assert.ok(text.includes(fileName));
  assert.deepEqual(errors, []);
  console.log(
    "Профиль, общие заметки, события, связи, источники и отмена проверены",
  );
} finally {
  await b.close();
  await server.close();
}
