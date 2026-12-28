import assert from "node:assert/strict";
import { preview } from "vite";
import { launchBrowser } from "./browser.mjs";

const server = await preview({
  preview: { host: "127.0.0.1", port: 4198, strictPort: true },
});
const browser = await launchBrowser();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(process.env.CI ? 30000 : 7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.isTauri = true;
    window.downloads = [];
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" } },
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        if (cmd === "plugin:app|version") return "0.9.9";
        if (cmd === "install_update") window.downloads.push(args.tag);
        return 1;
      },
    };
  });
  let calls = 0;
  let reply = {
    tag_name: "v0.10.0",
    assets: [{ name: "latest.json" }],
  };
  await p.route("https://api.github.com/**", (route) => {
    calls++;
    assert.equal(
      route.request().url(),
      "https://api.github.com/repos/Merrcurys/Treeborn/releases/latest",
    );
    assert.equal(route.request().postData(), null);
    return reply
      ? route.fulfill({
          status: reply.status ?? 200,
          json: reply,
          headers: { "access-control-allow-origin": "*" },
        })
      : route.abort();
  });
  await p.goto("http://127.0.0.1:4198");
  await p.locator(".person").nth(13).waitFor();
  const icon = p.getByRole("button", {
    name: "Проверить обновления",
    exact: true,
  });
  await p.locator("button.update.available").waitFor();
  assert.equal(calls, 1);
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await p.locator(".heading").click();
  await p.getByText("Переименовать", { exact: true }).click();
  await p.getByPlaceholder("Название дерева").fill("Тест обновления");
  await p.getByText("Сохранить", { exact: true }).click();
  await icon.click();
  await p.getByText("Доступна версия v0.10.0").waitFor();
  assert.equal(calls, 2);
  assert.deepEqual(await p.evaluate(() => window.downloads), []);
  await p.getByText("Обновить и перезапустить").click();
  await p.waitForFunction(() => window.downloads.length === 1);
  assert.deepEqual(await p.evaluate(() => window.downloads), ["v0.10.0"]);
  reply = { tag_name: "v0.9.9" };
  await p.reload();
  await p.getByText("Тест обновления", { exact: true }).first().waitFor();
  assert.equal(await p.locator(".person.portrait").count(), 14);
  await p.getByTitle("Тёмная тема").click();
  await p.setViewportSize({ width: 390, height: 750 });
  await icon.click();
  await p.getByText(/актуальная версия/).waitFor();
  assert.ok(
    await p
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  reply = { status: 404 };
  await p.getByText("Проверить снова").click();
  await p.getByText(/Публичных выпусков Treeborn пока нет/).waitFor();
  reply = null;
  await p.getByText("Проверить снова").click();
  await p.getByText(/Не удалось связаться/).waitFor();
  await p.keyboard.press("Escape");
  await p.locator("dialog[open]").waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "Проверены уведомление о версии, ручная загрузка, сохранение дерева и работа без сети",
  );
} finally {
  await browser.close();
  await server.close();
}
