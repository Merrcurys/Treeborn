import { launchBrowser } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";

const server = await preview({
  preview: { host: "127.0.0.1", port: 4197, strictPort: true },
});
const browser = await launchBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 840 },
  });
  page.setDefaultTimeout(process.env.CI ? 30000 : 11000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const open = (name) => page.getByTitle(name, { exact: true }).first().click();
  const click = (name) => page.getByText(name, { exact: true }).first().click();
  const heading = page.locator(".heading");
  const checkTitle = async (name) => {
    await page
      .locator(".heading span")
      .getByText(name, { exact: true })
      .waitFor();
  };
  const select = async (name) => {
    await heading.click();
    assert.equal(await page.locator(".tree-list [aria-current]").count(), 1);
    await page
      .locator(".tree-list button")
      .filter({ hasText: name })
      .last()
      .click();
    await checkTitle(name);
  };
  const load = async (person, prefix, action) => {
    const ged =
      "0 @I1@ INDI\n1 NAME " +
      person +
      " /Тестов/\n1 OBJE\n2 FILE " +
      prefix +
      ".png\n1 OBJE\n2 FILE " +
      prefix +
      ".txt\n0 TRLR";
    await page.locator("input[hidden]").setInputFiles([
      {
        name: "Север.ged",
        buffer: Buffer.from(ged),
        mimeType: "application/octet-stream",
      },
      {
        name: prefix + ".png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        ),
        mimeType: "image/png",
      },
      {
        name: prefix + ".txt",
        buffer: Buffer.from(prefix),
        mimeType: "text/plain",
      },
    ]);
    await click(action);
    await page.locator(".person").filter({ hasText: person }).waitFor();
  };
  const checkArchive = async (person, prefix) => {
    await open("Люди");
    assert.equal(
      await page.locator("article [title='На дереве']").count(),
      person ? 1 : 0,
    );
    if (person)
      assert.ok((await page.locator("article").innerText()).includes(person));
    await page.keyboard.press("Escape");
    for (const [section, ext] of [
      ["Фотографии", "png"],
      ["Документы", "txt"],
    ]) {
      await open(section);
      await click("Все файлы");
      assert.deepEqual(
        await page.locator(".asset strong").allTextContents(),
        prefix ? [prefix + "." + ext] : [],
      );
    }
    await open("Дерево");
  };

  await page.goto("http://127.0.0.1:4197");
  await page.locator(".person").first().waitFor();
  await load("Иван", "one", "Заменить дерево");
  // В изолированном профиле оставляем только ключи прежней версии.
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("keyval-store");
        request.onsuccess = () => {
          const tx = request.result.transaction("keyval", "readwrite");
          tx.objectStore("keyval").delete("treeborn-info:treeborn");
          tx.oncomplete = () => {
            request.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await checkTitle("Север");
  await checkArchive("Иван", "one");
  await heading.click();
  await click("Новое дерево");
  await page.getByPlaceholder("Название дерева").fill("Юг");
  await click("Создать дерево");
  await checkTitle("Юг");
  await checkArchive("", "");
  await open("Импорт и экспорт");
  assert.equal(await page.getByText("Восстановить резервную копию").count(), 0);
  await page.keyboard.press("Escape");
  await click("Добавить первого человека");
  await page.getByLabel("Имя", { exact: true }).fill("Ирина");
  await click("Сохранить");
  await heading.click();
  await click("Переименовать");
  await page.getByPlaceholder("Название дерева").fill("Центр");
  await click("Сохранить");
  await page.getByText("Сохранено локально", { exact: true }).first().waitFor();
  await page.reload();
  await checkTitle("Центр");
  await checkArchive("Ирина", "");
  await load("Марк", "two", "Открыть как новое дерево");
  await checkTitle("Север (2)");
  await checkArchive("Марк", "two");
  await open("Импорт и экспорт");
  const download = page.waitForEvent("download");
  await click("ZIP со всеми файлами");
  const data = unzipSync(await readFile(await (await download).path()));
  const saved = JSON.parse(strFromU8(data["tree.json"]));
  assert.deepEqual(
    saved.people.map((p) => p.name),
    ["Марк"],
  );
  assert.deepEqual(saved.people[0].files.map((f) => f.name).sort(), [
    "two.png",
    "two.txt",
  ]);

  await page.setViewportSize({ width: 390, height: 770 });
  await open("Тёмная тема");
  await select("Центр");
  await checkArchive("Ирина", "");
  await select("Север");
  await checkArchive("Иван", "one");
  await open("Импорт и экспорт");
  await click("Восстановить резервную копию");
  await click("Восстановить копию");
  await page.locator(".person").nth(13).waitFor();
  await select("Север (2)");
  await page.reload();
  await checkTitle("Север (2)");
  await checkArchive("Марк", "two");
  await open("Дерево");
  async function removeCurrent() {
    await heading.click();
    await click("Удалить дерево");
    const input = page.getByLabel("Введите слово «Удалить»");
    const submit = page.getByRole("button", {
      name: "Удалить дерево",
      exact: true,
    });
    await input.fill("удалить");
    assert.ok(await submit.isDisabled());
    await input.fill("Удалить");
    await submit.click();
    await input.waitFor({ state: "detached" });
  }
  await removeCurrent();
  await page.reload();
  await heading.waitFor();
  await heading.click();
  assert.equal(await page.locator(".tree-list button").count(), 2);
  assert.equal(
    await page.locator(".tree-list").getByText("Север (2)").count(),
    0,
  );
  await page.keyboard.press("Escape");
  await removeCurrent();
  await removeCurrent();
  await page.reload();
  await checkTitle("Моё дерево");
  assert.equal(await page.locator(".person").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Проверены старое хранилище, переключение деревьев, изоляция людей, вложений, экспорта и резервных копий",
  );
} finally {
  await browser.close();
  await server.close();
}
