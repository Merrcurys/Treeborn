import assert from "node:assert/strict";
import { createServer } from "vite";
import { readFile } from "node:fs/promises";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { read, archive, database, importData } =
    await server.ssrLoadModule("/src/io.ts");
  const { summary, ged, parseGed, parseRecords, records, details } =
    await server.ssrLoadModule("/src/gedcom.ts");
  const { merge, candidates } = await server.ssrLoadModule("/src/merge.ts");
  const { problems } = await server.ssrLoadModule("/src/problems.ts");
  const { profile, commitProfile } =
    await server.ssrLoadModule("/src/facts.ts");
  const { localDate, gedDate } = await server.ssrLoadModule("/src/dates.ts");
  const { full, splitGiven } = await server.ssrLoadModule("/src/tree.ts");
  const { displayName, life, cardDates, maidenLine } =
    await server.ssrLoadModule("/src/view.ts");
  const datesTree = parseGed(
    "0 @I1@ INDI\n1 NAME Вера /Летова/\n2 SURN Летова\n2 _MARNM Полевая\n1 BIRT\n2 DATE ABT 1899\n1 DEAT Y\n1 EVEN\n2 DATE АВТ 1911\n0 @I2@ INDI\n1 NAME Люба /Тестова/\n1 DEAT Y\n0 TRLR",
    "dates",
  );
  const [known, unknown] = datesTree.people;
  assert.equal(life(known), "Около 1899");
  assert.equal(life(unknown), "");
  assert.equal(life({ ...known, born: "?", died: "?" }), "");
  assert.equal(life({ ...unknown, died: "1991" }), "ум. 1991");
  assert.equal(
    life({ ...known, died: "1 MAR 1977" }),
    "Около 1899 – 01.03.1977",
  );
  assert.equal(cardDates(known, "none"), "");
  assert.equal(cardDates(unknown, "dead"), "");
  assert.equal(maidenLine(known), "(Летова)");
  assert.equal(maidenLine({ ...known, last: known.maiden }), "");
  for (const s of ["ABT 1899", "АВТ 1899", "AВT. 1899", "abt\u00a01899"])
    assert.equal(localDate(s), "Около 1899");
  const { labelDate, setValue } = await server.ssrLoadModule("/src/facts.ts");
  const formDates = profile(known, datesTree);
  const event = formDates.rec.children.find((n) => n.tag === "EVEN");
  assert.equal(labelDate(event), "Около 1911");
  setValue(event, "DATE", "BEF 1930");
  assert.equal(labelDate(event), "BEF 1930");
  known.born = "АВТ 1899";
  commitProfile(known, formDates, datesTree);
  assert.equal(life(known), "АВТ 1899");
  for (const [ext, write] of [
    ["zip", archive],
    ["sqlite", database],
  ]) {
    const out = await write(datesTree);
    const restored = await read(new File([out], "test." + ext));
    assert.equal(life(restored.people[0]), "АВТ 1899");
    assert.equal(
      labelDate(
        restored.people[0].record.children.find((n) => n.tag === "EVEN"),
      ),
      "BEF 1930",
    );
  }
  for (const version of ["5.5.1", "7.0"]) {
    const data = ged(datesTree, version);
    assert.ok(data.includes("2 DATE ABT 1899"));
    assert.equal(life(parseGed(data, "dates").people[0]), "Около 1899");
  }
  const formRu = profile(known, datesTree);
  known.born = "Около 1899";
  commitProfile(known, formRu, datesTree);
  assert.equal(life(known), "Около 1899");
  assert.deepEqual(splitGiven("Анна Мария"), {
    name: "Анна Мария",
    patronymic: "",
  });
  assert.equal(displayName({ name: "Анна Ильинична" }, false), "Анна");
  assert.equal(displayName({ name: "Анна Мария" }, false), "Анна Мария");
  const { surnameFor, patronymicFor, nameSuggestions } =
    await server.ssrLoadModule("/src/names.ts");
  for (const [man, woman] of [
    ["Соловьёв", "Соловьёва"],
    ["Толстой", "Толстая"],
    ["Осенний", "Осенняя"],
    ["Седых", "Седых"],
    ["Шевченко", "Шевченко"],
    ["СМИРНОВ", "СМИРНОВА"],
    ["Иванов-Морской", "Иванова-Морская"],
    ["Белый", "Белая"],
    ["Ильин", "Ильина"],
  ]) {
    assert.equal(surnameFor(man, "F"), woman);
    assert.equal(surnameFor(woman, "M"), man);
  }
  for (const [name, son, daughter] of [
    ["Павел", "Павлович", "Павловна"],
    ["Никита", "Никитич", "Никитична"],
    ["Сергей", "Сергеевич", "Сергеевна"],
    ["Игорь", "Игоревич", "Игоревна"],
    ["Лев", "Львович", "Львовна"],
    ["Андрей Петрович", "Андреевич", "Андреевна"],
    ["Илья", "Ильич", "Ильинична"],
    ["Дмитрий", "Дмитриевич", "Дмитриевна"],
    ["Юрий", "Юрьевич", "Юрьевна"],
    ["Иван", "Иванович", "Ивановна"],
    ["Пётр", "Петрович", "Петровна"],
    ["?", "", ""],
  ]) {
    assert.equal(patronymicFor(name, "M"), son);
    assert.equal(patronymicFor(name, "F"), daughter);
  }
  const mother = { name: "Анна", sex: "F", last: "Смирнова" };
  assert.deepEqual(nameSuggestions("Ребёнок", "M", mother), {
    last: "Смирнов",
    maiden: "",
    patronymic: "",
  });
  assert.deepEqual(
    nameSuggestions("Ребёнок", "F", mother, {
      name: "Лев",
      sex: "M",
      last: "Иванов",
    }),
    { last: "Иванова", maiden: "Иванова", patronymic: "Львовна" },
  );
  const names = parseGed(
    "0 @I1@ INDI\n1 NAME Анна Ильинична /Тестова/\n2 GIVN Анна\n1 SEX X\n0 @I2@ INDI\n1 NAME Лев /Тестов/\n2 _PATRONYMIC Никитич\n0 TRLR",
    "names",
  );
  assert.equal(names.people[0].patronymic, "Ильинична");
  assert.equal(full(names.people[1]), "Лев Никитич Тестов");
  names.people[0].maiden = names.people[0].last;
  for (const person of names.people) {
    const form = profile(person, names);
    person.patronymic = "Примеров" + (person === names.people[0] ? "на" : "ич");
    commitProfile(person, form, names);
  }
  for (const version of ["5.5.1", "7.0"]) {
    const result = parseGed(ged(names, version), "names");
    assert.equal(result.people[0].name, "Анна");
    assert.equal(result.people[0].maiden, "Тестова");
    assert.equal(result.people[0].patronymic, "Примеровна");
    assert.equal(result.people[0].sex, "X");
    assert.equal(full(result.people[1]), "Лев Примерович Тестов");
    assert.equal(displayName(result.people[1], false), "Лев");
  }
  assert.equal(
    localDate("FROM JAN 1979 TO MAY 1980"),
    "С января 1979 по май 1980",
  );
  assert.equal(
    localDate("BET MAR 1870 AND JUN 1871"),
    "Между мартом 1870 и июнем 1871",
  );
  assert.equal(
    gedDate("Между мартом 1870 и июнем 1871"),
    "BET MAR 1870 AND JUN 1871",
  );
  assert.equal(gedDate("15.03.1991"), "15 MAR 1991");
  assert.equal(
    localDate("BET 1 FEB 1990 AND 24 DEC 1991"),
    "Между 01.02.1990 и 24.12.1991",
  );
  for (const date of [
    "FROM 1979",
    "BET 1950 AND 1959",
    "FROM JAN 1979 TO 5 APR 1980",
    "TO 1991",
    "ABT 1900",
    "BEF 1931",
    "AFT 2000",
    "EST 1944",
    "CAL 3 MAR 1912",
    "INT 1901 (текст)",
  ]) {
    assert.equal(gedDate(localDate(date)), date);
    assert.doesNotMatch(localDate(date), /\b[A-Z]{2,4}\b/);
  }
  assert.equal(localDate("7 ноября"), "07.11");
  assert.equal(gedDate("15 марта 1991"), "15 MAR 1991");
  assert.equal(
    problems(
      parseGed(
        "0 @I@ INDI\n1 NAME Test /One/\n1 BIRT\n2 DATE сентябрь 1900\n1 DEAT\n2 DATE 12 мая\n0 TRLR",
        "test",
      ),
    ).length,
    0,
  );
  const notes7 = [
    "0 HEAD",
    "1 GEDC",
    "2 VERS 7.0",
    "0 @I@ INDI",
    "1 NAME Test /Notes/",
    "2 NOTE Name note",
    "1 RESN CONFIDENTIAL",
    "1 NOTE Text",
    "2 CONT Second line",
    "2 LANG ru",
    "2 MIME text/plain",
    "2 TRAN Translation",
    "3 LANG en",
    "1 SNOTE @N@",
    "1 BIRT",
    "2 DATE 31 FEB 1900",
    "2 NOTE Event",
    "2 SOUR @S@",
    "3 NOTE Citation",
    "1 EVEN",
    "2 DATE FROM 2010 TO 2005",
    "0 @N@ SNOTE Shared",
    "1 CONT Shared line",
    "1 MIME text/html",
    "1 TRAN Alternative",
    "2 LANG en",
    "0 @S@ SOUR",
    "1 TITL Book",
    "1 NOTE Archive",
    "0 TRLR",
  ].join("\n");
  const sample = parseGed(notes7, "Notes");
  const rec = sample.people[0];
  const editor = profile(rec, sample);
  assert.equal(editor.private, true);
  editor.nick = "Test";
  commitProfile(rec, editor, sample);
  assert.equal(problems(sample).length, 2);
  for (const v of ["5.5.1", "7.0"]) {
    const reloaded = parseGed(ged(sample, v), "test");
    const text = details(reloaded, reloaded.people[0]);
    for (const note of [
      "Name note",
      "Second line",
      "Translation",
      "Shared line",
      "Alternative",
      "Event",
      "Citation",
      "Archive",
      "text/html",
      "text/plain",
    ])
      assert.ok(text.includes(note), note);
    assert.deepEqual(summary(reloaded), summary(sample));
  }
  const fixture = [
    "0 HEAD",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
    "0 @I1@ INDI",
    "1 NAME Test /One/",
    "1 SEX F",
    "1 FAMS @F1@",
    "1 NOTE First",
    "2 CONT  line",
    "2 CONC ...",
    "1 NOTE Second",
    "1 NOTE @N1@",
    "1 BIRT",
    "2 DATE 1900",
    "2 SOUR @S1@",
    "3 PAGE 15",
    "1 BAPM",
    "2 DATE 1901",
    "1 EVEN",
    "2 TYPE Test",
    "2 NOTE " + "слово ".repeat(120),
    "1 BURI",
    "2 PLAC Cemetery",
    "2 NOTE Grave",
    "1 OBJE @M1@",
    "1 _CUSTOM Contents",
    "2 _MORE 123",
    "0 @I2@ INDI",
    "1 NAME Test /Two/",
    "1 FAMS @F1@",
    "0 @F1@ FAM",
    "1 WIFE @I1@",
    "1 HUSB @I2@",
    "1 MARR",
    "2 DATE 1920",
    "1 DIV",
    "2 DATE 1930",
    "1 NOTE family",
    "0 @S1@ SOUR",
    "1 TITL Book",
    "1 NOTE book note",
    "0 @N1@ NOTE Shared",
    "0 @M1@ OBJE",
    "1 FILE media/test.jpg",
    "2 FORM jpg",
    "0 TRLR",
  ].join("\n");
  const file = (data, ext = "ged") => new File([data], "test." + ext);
  const image = new File([new Uint8Array([0, 5, 170, 255])], "test.jpg", {
    type: "image/jpeg",
  });
  const { tree: t, missing } = await importData(file(fixture), [image]);
  assert.equal(missing, 0);
  assert.equal((await importData(file(fixture))).missing, 1);
  assert.equal(t.people[0].files.length, 1);
  assert.match(details(t, t.people[0]), /Shared/);
  assert.match(details(t, t.people[0]), /Book/);
  const gdz = zipSync({
    "gedcom.ged": strToU8(fixture),
    "media/test.jpg": new Uint8Array(await image.arrayBuffer()),
  });
  assert.equal((await read(file(gdz, "gdz"))).people[0].files.length, 1);
  assert.equal(t.people[0].note, "First\n line...");
  t.root = "@I2@";
  t.people[0].name = "Edited";
  t.people[0].sites[0].point = [-34.5, 120];
  t.people[0].note = "hello@example.com\nТекст";
  const dup = merge(t, t, {});
  assert.equal(dup.people.length, 4);
  assert.equal(dup.families.length, 2);
  assert.equal(candidates(t, t).length, 2);
  assert.equal(dup.families[1].parents[0], dup.people[2].id);
  assert.equal(
    dup.people[2].record.children.find((n) => n.tag === "OBJE").value,
    dup.records.at(-1).id,
  );
  const matched = merge(t, t, { "@I1@": "@I1@", "@I2@": "@I2@" });
  assert.equal(matched.people.length, 2);
  assert.equal(matched.families.length, 1);
  assert.equal(matched.people[0].files.length, 2);
  assert.throws(() => merge(t, t, { "@I1@": "@I1@", "@I2@": "@I1@" }));
  assert.throws(() => parseGed("0 @I@ INDI\n0 @I@ INDI", "test"));
  await assert.rejects(read(file("bad", "sqlite")));

  async function check(tree) {
    const expected = summary(tree);
    for (const v of ["5.5.1", "7.0"]) {
      const data = ged(tree, v),
        result = await read(file(data));
      assert.ok(data.includes("2 VERS " + v));
      if (v === "7.0") {
        assert.doesNotMatch(data, /^\d+ CONC /m);
        if (tree === t) assert.match(data, /0 @N1@ SNOTE Shared/);
      }
      assert.deepEqual(summary(result), { ...expected, Файлы: 0 });
      const actual = records(result);
      for (const n of records(tree)) {
        const x = actual.find((x) => x.id === n.id);
        assert.ok(
          JSON.stringify(x) === JSON.stringify(n),
          "record mismatch " + n.tag,
        );
      }
    }
    for (const [ext, write] of [
      ["zip", archive],
      ["sqlite", database],
    ]) {
      const out = await write(tree);
      const restored = await read(file(out, ext));
      assert.deepEqual(summary(restored), expected);
      assert.equal(restored.root, tree.root);
      assert.ok(
        JSON.stringify(restored.people) === JSON.stringify(tree.people),
      );
      assert.ok(
        JSON.stringify(restored.families) === JSON.stringify(tree.families),
      );
      assert.ok(
        JSON.stringify(restored.records) === JSON.stringify(tree.records),
      );
      for (const [i, p] of tree.people.entries())
        for (const [j, { file: f }] of p.files.entries()) {
          const r = restored.people[i].files[j].file;
          assert.equal(f.name, r.name);
          assert.equal(f.type, r.type);
          assert.deepEqual(await f.arrayBuffer(), await r.arrayBuffer());
        }
    }
    console.log("Проверены GEDCOM 5.5.1 и 7.0, ZIP и SQLite");
  }
  await check(t);
  const { linkRelative, parentsOf } =
    await server.ssrLoadModule("/src/relatives.ts");
  const { kinship } = await server.ssrLoadModule("/src/kinship.ts");
  const { connections } = await server.ssrLoadModule("/src/events.ts");
  const familyTree = parseGed(
    "0 @I1@ INDI\n1 NAME Сергей\n1 SEX M\n0 @I2@ INDI\n1 NAME Юлия\n1 SEX F\n0 @I3@ INDI\n1 NAME Глеб\n1 SEX M\n0 @I4@ INDI\n1 NAME Инна\n1 SEX F\n0 @I5@ INDI\n1 NAME Марк\n1 SEX M\n0 TRLR",
    "Семья",
  );
  const [father, daughter, brother, adoptedDaughter, adoptiveFather] =
    familyTree.people;
  linkRelative(familyTree, father, daughter, "Ребёнок", "");
  linkRelative(familyTree, daughter, brother, "Брат или сестра", "");
  linkRelative(familyTree, father, adoptedDaughter, "Приёмный ребёнок", "");
  linkRelative(familyTree, daughter, adoptiveFather, "Приёмный родитель", "");
  assert.deepEqual(parentsOf(familyTree, daughter, false), [father]);
  assert.deepEqual(parentsOf(familyTree, daughter, true), [adoptiveFather]);
  assert.deepEqual(parentsOf(familyTree, brother, false), [father]);
  assert.equal(
    kinship(familyTree, father.id).get(adoptedDaughter.id),
    "Приёмная дочь",
  );
  assert.equal(
    kinship(familyTree, daughter.id).get(adoptiveFather.id),
    "Приёмный отец",
  );
  const blood = connections(familyTree, daughter.id).blood;
  assert.ok(
    blood.has(brother.id) &&
      !blood.has(adoptiveFather.id) &&
      !blood.has(adoptedDaughter.id),
  );
  for (const version of ["5.5.1", "7.0"]) {
    const text = ged(familyTree, version);
    assert.equal(
      text.split(version === "7.0" ? "2 PEDI ADOPTED" : "2 PEDI adopted")
        .length,
      3,
    );
    const restored = parseGed(text, "Семья");
    assert.equal(
      kinship(restored, daughter.id).get(adoptiveFather.id),
      "Приёмный отец",
    );
  }
  await check(familyTree);

  const { applyFile, upgradeFiles, mediaIndex } =
    await server.ssrLoadModule("/src/media.ts");
  const { avatarFile } = await server.ssrLoadModule("/src/tree.ts");
  const shared = await read(file(await archive(t), "zip"));
  const [one, two] = shared.people;
  const item = one.files[0];
  const ids = [one.id, two.id];
  item.note = "Семейный архив";
  item.info = {
    date: "1952",
    place: "Село",
    faces: [{ person: one.id, x: 0.3, y: 0.65 }],
  };
  applyFile(shared, { item, ids });
  one.portrait = { id: item.id, x: 0.1, y: 0.4, zoom: 2 };
  two.portrait = { id: item.id, x: 0.8, y: 0.6, zoom: 3 };
  assert.equal(avatarFile(one), avatarFile(two));
  assert.equal(summary(shared).Файлы, 1);
  assert.equal(mediaIndex(shared).get(item.id).people.length, 2);
  await check(shared);
  applyFile(shared, { item: { ...item, document: true }, ids });
  assert.equal(avatarFile(two), item.file);
  await check(shared);
  const merged = merge(shared, shared, {});
  assert.equal(mediaIndex(merged).size, 2);
  assert.equal(
    merged.people[2].files[0].info.faces[0].person,
    merged.people[2].id,
  );
  assert.equal(merged.people[2].portrait.id, merged.people[3].files[0].id);
  assert.notEqual(merged.people[2].portrait.id, item.id);

  const advanced = parseGed(
    "0 @I1@ INDI\n1 NAME Лев /Волков/\n0 @I2@ INDI\n1 NAME Анна /Волкова/\n0 TRLR",
    "Тест",
  );
  const who = advanced.people[0];
  const editProfile = profile(who, advanced);
  const { createRecord } = await server.ssrLoadModule("/src/facts.ts");
  const { node } = await server.ssrLoadModule("/src/gedcom.ts");
  const sharedId = createRecord(editProfile, "NOTE");
  const sourceId = createRecord(editProfile, "SOUR");
  const objectId = createRecord(editProfile, "OBJE");
  editProfile.library[0].value = "История";
  editProfile.library[0].children.push(
    node("TRAN", "Story", [node("LANG", "English")]),
  );
  editProfile.library[1].children.push(
    node("TITL", "Архив"),
    node("_FUND", "37"),
  );
  editProfile.library[2].children.push(
    node("FILE", "test.jpg", [node("FORM", "jpg")]),
  );
  editProfile.biography = "Биография человека";
  editProfile.shared.set(sharedId, ["@I2@"]);
  editProfile.rec.children.push(
    node("NOTE", sharedId),
    node("FACT", "170", [node("TYPE", "Рост")]),
    node("EVEN", "Служба", [
      node("TYPE", "Мобилизация"),
      node("SOUR", sourceId, [node("QUAY", "3")]),
      node("OBJE", objectId),
      node("ASSO", "@I2@", [node("ROLE", "WITN")]),
    ]),
  );
  commitProfile(who, editProfile, advanced);
  assert.equal(profile(who, advanced).biography, "Биография человека");
  assert.ok(
    advanced.people[1].record.children.some((c) => c.value === sharedId),
  );
  await check(advanced);
  const {removeAssociations}=await server.ssrLoadModule("/src/facts.ts");
  removeAssociations(advanced,advanced.people[1]);
  assert.doesNotMatch(ged(advanced,"7.0"),/ASSO @I2@/);
  assert.match(ged(advanced,"7.0"),/SNOTE История/);

  const old = unzipSync(await archive(t));
  const previous = JSON.parse(strFromU8(old["tree.json"]));
  delete previous.people[0].portrait;
  delete previous.people[0].files[0].id;
  delete previous.people[0].files[0].document;
  old["tree.json"] = strToU8(JSON.stringify(previous));
  const legacy = await read(file(zipSync(old), "zip"));
  assert.equal(avatarFile(legacy.people[0]).name, image.name);
  legacy.people[0].files = [image];
  delete legacy.people[0].portrait;
  assert.equal(avatarFile(upgradeFiles(legacy).people[0]), image);
  const corrupt = unzipSync(await archive(shared));
  const bad = JSON.parse(strFromU8(corrupt["tree.json"]));
  bad.people[0].portrait.zoom = -1;
  corrupt["tree.json"] = strToU8(JSON.stringify(bad));
  await assert.rejects(read(file(zipSync(corrupt), "zip")), /кадрирования/);
  console.log(
    "Проверены общие вложения, старые деревья и индивидуальные кадры",
  );
  if (process.argv[2]) {
    const bytes = await readFile(process.argv[2]);
    const tree = await read(file(bytes));
    const nodes = parseRecords(bytes.toString("utf8")).filter(
      (n) => !["HEAD", "TRLR"].includes(n.tag),
    );
    const materialized = records(tree);
    assert.equal(nodes.length, materialized.length);
    const changes = nodes.filter(
      (n) =>
        JSON.stringify(n) !==
        JSON.stringify(materialized.find((x) => x.id === n.id)),
    );
    assert.equal(changes.length, 0);
    await check(tree);
  }
} finally {
  await server.close();
}
