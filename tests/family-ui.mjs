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
  await p
    .locator("input[hidden]")
    .setInputFiles({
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
  assert.deepEqual(errors, []);
  console.log("Пунктирные карточки, линии, прокрутка и списки проверены");
} finally {
  await browser.close();
  await server.close();
}
