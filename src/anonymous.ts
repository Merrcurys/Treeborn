import type { Person, Tree } from "./tree";
import { restriction } from "./facts";

function known(text = "") {
  return !/^(?:[\s?._–—-]*|н\.?\s*н\.?|n\.?\s*n\.?|неизвест(?:ен|на|но|ный|ная)|unknown)$/iu.test(
    text.trim(),
  );
}
export function unnamed(p: Person) {
  return ![p.name, p.last, p.patronymic, p.maiden].some((s) => known(s));
}

function genitive(name: string, sex: string) {
  const key = name.toLowerCase();
  const forms: Record<string, string> = {
    павел: "Павла",
    лев: "Льва",
    пётр: "Петра",
    петр: "Петра",
    яков: "Якова",
    любовь: "Любови",
    илья: "Ильи",
    яша: "Яши",
    никита: "Никиты",
  };
  if (Object.hasOwn(forms, key)) return forms[key];
  if (/ия$/i.test(key)) return name.slice(0, -1) + "и";
  if (/[ая]$/i.test(key))
    return name.slice(0, -1) + (/[гкхжчшщ]а$|я$/.test(key) ? "и" : "ы");
  if (/[йь]$/.test(key)) return name.slice(0, -1) + (sex === "F" ? "и" : "я");
  if (sex !== "F" && /[бвгджзклмнпрстфхцчшщ]$/.test(key)) return name + "а";
  return name;
}

// Подпись живёт только в представлении. Она не подменяет NAME при обмене.
export function anonymousNames(t: Tree, hidePrivate = false) {
  const people = new Map(t.people.map((p) => [p.id, p]));
  const result = new Map<string, string>();
  function names(ids: string[]) {
    const labels = [...new Set(ids)].flatMap((id) => {
      const relative = people.get(id);
      if (
        !relative ||
        !known(relative.name) ||
        (hidePrivate && restriction(relative.record))
      )
        return [];
      return [genitive(relative.name.trim().split(/\s+/)[0], relative.sex)];
    });
    if (labels.length > 2) return labels[0] + " и ещё " + (labels.length - 1);
    return labels.join(" и ");
  }
  for (const p of t.people) {
    if (!unnamed(p)) continue;
    const unions = t.families.filter((f) => f.parents.includes(p.id));
    const roles = unions.flatMap(
      (f) =>
        f.record?.children.filter((c) => c.value === p.id).map((c) => c.tag) ??
        [],
    );
    const sex = ["M", "F"].includes(p.sex)
      ? p.sex
      : roles.includes("WIFE")
        ? "F"
        : roles.includes("HUSB")
          ? "M"
          : "U";
    const role = (m: string, f: string, u: string) =>
      sex === "F" ? f : sex === "M" ? m : u;
    const children = names(unions.flatMap((f) => f.children));
    const spouses = names(
      unions.flatMap((f) => f.parents.filter((id) => id !== p.id)),
    );
    const parents = names(
      t.families
        .filter((f) => f.children.includes(p.id))
        .flatMap((f) => f.parents),
    );
    const label = children
      ? role("Отец", "Мать", "Родитель") + "\n" + children
      : spouses
        ? role("Муж", "Жена", "Супруг(а)") + "\n" + spouses
        : parents
          ? role("Сын", "Дочь", "Ребёнок") + "\n" + parents
          : "Имя неизвестно";
    result.set(p.id, label);
  }
  return result;
}
