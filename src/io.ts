import { blank, type Tree, type Family, type Person } from "./tree";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
export async function download(file: File) {
  if (isTauri()) {
    const path = await save({ defaultPath: file.name });
    if (path) await writeFile(path, new Uint8Array(await file.arrayBuffer()));
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}
export function ged(t: Tree) {
  const lines = [
    "0 HEAD",
    "1 SOUR Treeborn",
    "1 SUBM @S1@",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
    "0 @S1@ SUBM",
    "1 NAME Treeborn",
  ];
  const id = new Map(t.people.map((p, i) => [p.id, "@I" + (i + 1) + "@"]));
  for (const p of t.people) {
    lines.push(
      "0 " + id.get(p.id) + " INDI",
      "1 NAME " + p.name + " /" + p.last + "/",
      ...(p.maiden ? ["2 SURN " + p.maiden, "2 _MARNM " + p.last] : []),
      "1 SEX " + p.sex,
    );
    if (p.born || p.place) {
      lines.push("1 BIRT");
      if (p.born) lines.push("2 DATE " + p.born);
      if (p.place) lines.push("2 PLAC " + p.place);
    }
    if (p.died)
      lines.push(
        ...(p.died === "Y" ? ["1 DEAT Y"] : ["1 DEAT", "2 DATE " + p.died]),
      );
    if (p.job) lines.push("1 OCCU " + p.job);
    if (p.note) lines.push("1 NOTE " + p.note.replace(/\r?\n/g, "\r\n2 CONT "));
    t.families.forEach((f, i) => {
      if (f.parents.includes(p.id)) lines.push("1 FAMS @F" + i + "@");
      if (f.children.includes(p.id)) lines.push("1 FAMC @F" + i + "@");
    });
  }
  t.families.forEach((f, i) => {
    lines.push("0 @F" + i + "@ FAM");
    const first = t.people.find((p) => p.id === f.parents[0]),
      second = t.people.find((p) => p.id === f.parents[1]);
    const swap = first?.sex === "F" || second?.sex === "M";
    f.parents.forEach((p, j) =>
      lines.push(
        "1 " + (Boolean(j) !== swap ? "WIFE" : "HUSB") + " " + id.get(p),
      ),
    );
    for (const c of f.children) lines.push("1 CHIL " + id.get(c));
  });
  return [...lines, "0 TRLR", ""].join("\r\n");
}
export function parseGed(data: string, title: string): Tree {
  let p: Person | undefined,
    f: Family | undefined,
    tag = "";
  const people: Person[] = [],
    families: Family[] = [];
  for (const line of data.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    const match = line
      .trim()
      .match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\w+)(?:\s+(.*))?$/);
    if (!match) continue;
    const [, l, id, k, v = ""] = match;
    if (l === "0") {
      p = undefined;
      f = undefined;
      tag = "";
      if (k === "INDI" && id) {
        p = { ...blank(), id };
        people.push(p);
      }
      if (k === "FAM") {
        f = { parents: [], children: [] };
        families.push(f);
      }
    } else if (l === "1") {
      tag = k;
      if (f && ["HUSB", "WIFE"].includes(k)) f.parents.push(v);
      if (f && k === "CHIL") f.children.push(v);
      if (!p) continue;
      if (k === "NAME") {
        const [a, b] = v.split("/");
        p.name = a.trim();
        p.last = b?.trim() || "";
      }
      if (k === "OCCU") p.job = v;
      if (k === "SEX") p.sex = v;
      if (k === "DEAT" && v !== "N") p.died = "Y";
      if (k === "NOTE") p.note = v;
    } else if (p && l === "2") {
      if (tag === "NAME" && k === "GIVN") p.name = v;
      if (tag === "NAME" && k === "SURN") {
        if (p.last && p.last !== v) p.maiden = v;
        else p.last = v;
      }
      if (tag === "NAME" && k === "_MARNM" && v) {
        if (p.last !== v && p.last) p.maiden = p.last;
        p.last = v;
      }
      if (tag === "BIRT" && k === "DATE") p.born = v;
      if (tag === "BIRT" && k === "PLAC") p.place = v;
      if (tag === "DEAT" && k === "DATE") p.died = v;
      if (tag === "NOTE" && ["CONT", "CONC"].includes(k))
        p.note += (k === "CONT" ? "\n" : "") + v;
    }
  }
  const ids = new Set(people.map((p) => p.id));
  if (!ids.size || ids.size !== people.length)
    throw Error("Проверьте записи INDI в файле GEDCOM");
  for (const fam of families) {
    fam.parents = fam.parents.filter((i) => ids.has(i)).slice(0, 2);
    fam.children = fam.children.filter((i) => ids.has(i));
  }
  return { people, families: families.filter((f) => f.parents.length), title };
}
export async function archive(t: Tree) {
  const entries: Record<string, Uint8Array> = { "tree.ged": strToU8(ged(t)) };
  const people = await Promise.all(
    t.people.map(async (p, i) => ({
      ...p,
      files: await Promise.all(
        p.files.map(async (f, j) => {
          const path =
            "media/" + i + "/" + j + "-" + f.name.replace(/[\\/:]/g, "_");
          entries[path] = new Uint8Array(await f.arrayBuffer());
          return { path, name: f.name, type: f.type };
        }),
      ),
    })),
  );
  entries["tree.json"] = strToU8(JSON.stringify({ ...t, people }));
  return zipSync(entries, { level: 1 });
}
export async function read(file: File): Promise<Tree> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!/\.zip$/i.test(file.name)) {
    let data = strFromU8(bytes);
    if (data.includes("�"))
      data = new TextDecoder("windows-1251").decode(bytes);
    return parseGed(data, file.name.replace(/\.[^.]+$/, ""));
  }
  let total = 0;
  const entries = unzipSync(bytes, {
    filter: (e) => {
      total += e.originalSize;
      if (total > 512 * 1024 * 1024) throw Error("Архив превышает 512 МБ");
      return true;
    },
  });
  if (!entries["tree.json"]) throw Error("Выберите ZIP, созданный в Treeborn");
  const t = JSON.parse(strFromU8(entries["tree.json"]));
  if (
    !Array.isArray(t.people) ||
    !Array.isArray(t.families) ||
    typeof t.title !== "string"
  )
    throw Error("Неверный формат");
  const ids = new Set<string>();
  for (const p of t.people) {
    if (
      ids.has(p.id) ||
      Object.keys(blank()).some(
        (k) => k !== "files" && typeof p[k] !== "string",
      )
    )
      throw Error("Ошибка данных");
    ids.add(p.id);
    p.files = p.files.map(
      ({ path, name, type }: { path: string; name: string; type: string }) => {
        if (!Object.hasOwn(entries, path)) throw Error("Нет вложения");
        return new File([new Uint8Array(entries[path])], name, { type });
      },
    );
  }
  for (const f of t.families)
    if (
      !Array.isArray(f.parents) ||
      !Array.isArray(f.children) ||
      ![...f.parents, ...f.children].every((id) => ids.has(id))
    )
      throw Error("Ошибка связей");
  return t;
}
