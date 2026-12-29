import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";

const server = await preview({
  preview: { host: "127.0.0.1", port: 4196, strictPort: true },
});
const browser = await launchBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 910 },
  });
  page.setDefaultTimeout(process.env.CI ? 30000 : 11000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const nav = (name) => page.getByTitle(name, { exact: true }).first().click();
  const sheet = page.locator("article.sheet");
  const dialog = page.locator("dialog[open]");
  const named = (name) => page.locator(".person").filter({ hasText: name });
  const pick = (file) => page.locator("input[hidden]").setInputFiles(file);
  const save = async () => {
    await button("Сохранить", sheet).click();
    await sheet.waitFor({ state: "detached" });
    await page
      .getByText("Сохранено локально", { exact: true })
      .first()
      .waitFor();
  };
  async function edit(name) {
    await named(name).click();
    await button("Изменить", sheet).click();
    await button("Файлы", sheet).click();
  }
  await page.goto("http://127.0.0.1:4196");
  await page.locator(".person").first().waitFor();
  await pick({
    name: "example.ged",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      "0 @I1@ INDI\n1 NAME Лев /Тестов/\n0 @I2@ INDI\n1 NAME Вера /Морская/\n0 @I3@ INDI\n1 NAME Римма /Тестова/\n0 TRLR",
    ),
  });
  await button("Заменить дерево").click();
  await edit("Лев");
  const bytes = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 250;
      const c = canvas.getContext("2d");
      c.fillStyle = "red";
      c.fillRect(0, 0, 250, 250);
      c.fillStyle = "blue";
      c.fillRect(250, 0, 250, 250);
      return canvas.toDataURL().split(",")[1];
    }),
    "base64",
  );
  const input = page.getByLabel("Прикрепить фотографии и документы");
  await input.setInputFiles({
    name: "group.png",
    mimeType: "image/png",
    buffer: bytes,
  });
  // Кадр можно сдвигать только после загрузки изображения.
  const cropReady = () => dialog.locator("button.primary:enabled").waitFor();
  await cropReady();
  const range = dialog.getByRole("slider");
  await range.fill("2");
  await dialog.locator(".frame").press("ArrowRight");
  await button("Применить", dialog).click();
  await button("Привязать людей", sheet).click();
  await dialog.getByRole("searchbox").fill("Морская");
  await dialog.getByRole("checkbox", { name: /Вера/ }).check();
  await button("Применить", dialog).click();
  await save();
  await page.reload();
  const avatar = named("Лев").locator("img");
  await avatar.waitFor();
  assert.equal(await avatar.evaluate((el) => el.style.transform), "scale(2)");
  assert.equal(await named("Вера").locator("img").count(), 0);
  await edit("Вера");
  await button("На аватар", sheet).click();
  await cropReady();
  await dialog.locator(".frame").press("ArrowLeft");
  await button("Применить", dialog).click();
  await save();
  assert.equal(await page.locator(".person.portrait").count(), 2);
  await nav("Фотографии");
  assert.ok(
    await page
      .locator(".archive .primary")
      .first()
      .evaluate((button) => {
        const color = getComputedStyle(button.querySelector("svg")).color;
        return (
          color === getComputedStyle(button).color &&
          color !== getComputedStyle(button).backgroundColor
        );
      }),
  );
  const folders = page.locator(".folder");
  assert.equal(await folders.count(), 2);
  await folders.filter({ hasText: "Тестов" }).click();
  await folders.filter({ hasText: "Лев" }).click();
  await page.getByText("group.png", { exact: true }).waitFor();
  await button("Все файлы").click();
  assert.equal(await page.locator(".asset").count(), 1);
  await page.locator(".asset img").first().click();
  await page.getByLabel("Увеличить изображение").click();
  assert.ok(
    await page
      .locator(".viewport")
      .evaluate((el) => el.scrollWidth > el.clientWidth * 2),
  );
  await page.getByLabel("Уменьшить изображение").click();
  await page.getByLabel("Закрыть просмотр").click();
  await button("Свойства").click();
  await dialog.getByLabel("Название файла").fill("Встреча");
  await dialog.getByLabel("Описание").fill("На даче");
  await dialog.getByLabel("Дата создания").fill("1979");
  await dialog.getByLabel("Место создания").fill("Дом");
  await dialog.locator("summary").click();
  await dialog.getByLabel("Кого отметить").selectOption({ index: 1 });
  await dialog.getByLabel("Отметить лицо на фотографии").click();
  await dialog.locator(".faces span").waitFor();
  await dialog.getByLabel("Документ").check();
  await button("Применить", dialog).click();
  assert.equal(await page.locator(".asset").count(), 0);
  await nav("Документы");
  assert.equal(await folders.count(), 2);
  await button("По человеку").click();
  assert.equal(await folders.count(), 2);
  await folders.filter({ hasText: "Вера" }).click();
  const event = page.waitForEvent("download");
  await nav("Скачать файл");
  assert.deepEqual(await readFile(await (await event).path()), bytes);
  await nav("Импорт и экспорт");
  const zipEvent = page.waitForEvent("download");
  await page.getByText("ZIP со всеми файлами", { exact: true }).click();
  const zip = unzipSync(await readFile(await (await zipEvent).path()));
  assert.equal(
    Object.keys(zip).filter((s) => s.startsWith("media/")).length,
    1,
  );
  const tree = JSON.parse(strFromU8(zip["tree.json"]));
  assert.equal(tree.inventory.Файлы, 1);
  for (const person of tree.people.slice(0, 2)) {
    assert.equal(person.files[0].name, "Встреча.png");
    assert.equal(person.files[0].note, "На даче");
    assert.equal(person.files[0].info.date, "1979");
    assert.equal(person.files[0].info.place, "Дом");
    assert.equal(person.files[0].info.faces.length, 1);
  }
  assert.equal(tree.people[0].files[0].id, tree.people[1].files[0].id);
  assert.ok(tree.people[0].portrait.x < 0.5 && tree.people[1].portrait.x > 0.5);
  await nav("Дерево");
  assert.equal(await page.locator(".person.portrait").count(), 2);
  await edit("Лев");
  await sheet.getByLabel("Документ", { exact: true }).uncheck();
  await button("Отмена", sheet).click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".person.portrait").count(), 2);
  await edit("Лев");
  assert.ok(await sheet.getByLabel("Документ", { exact: true }).isChecked());
  await button("Кадрировать", sheet).click();
  await cropReady();
  await range.fill("3");
  await button("Применить", dialog).click();
  await save();
  assert.equal(await avatar.evaluate((el) => el.style.transform), "scale(3)");
  await edit("Лев");
  await sheet.getByLabel("Документ", { exact: true }).uncheck();
  await save();
  assert.equal(await page.locator(".person.portrait").count(), 2);
  await edit("Лев");
  await sheet.getByTitle("Убрать из этой карточки").click();
  await save();
  assert.equal(await page.locator(".person.portrait").count(), 1);
  await nav("Документы");
  await page.setViewportSize({ width: 430, height: 790 });
  await page.getByLabel("Выбрать файл").setInputFiles({
    name: "record.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("pdf"),
  });
  const search = dialog.getByRole("searchbox");
  for (const name of ["Лев", "Римма", "Вера"]) {
    await search.fill(name);
    await dialog.getByRole("checkbox").check();
  }
  assert.ok(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await button("Добавить", dialog).click();
  assert.equal(await folders.count(), 2);
  await folders.filter({ hasText: "Тестов" }).click();
  assert.equal(await folders.count(), 2);
  await button("Все файлы").click();
  assert.equal(await page.locator(".asset").count(), 1);
  assert.equal(await page.locator(".asset .people button").count(), 3);
  assert.ok(
    await page
      .locator(".archive")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.reload();
  await named("Вера").waitFor();
  await page.setViewportSize({ width: 1360, height: 910 });
  await nav("Документы");
  await button("По человеку").click();
  assert.equal(await folders.count(), 3);
  assert.deepEqual(errors, []);
  console.log(
    "Кадрирование, связь с родственниками, папки и документы проверены",
  );
} finally {
  await browser.close();
  await server.close();
}
