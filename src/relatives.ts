import { base, individual, node } from "./gedcom";
import { isAdopted } from "./kinship";
import type { Family, Person, Tree } from "./tree";

export function parentsOf(tree: Tree, child: Person, adopted: boolean) {
  const ids = new Set(
    tree.families
      .filter(
        (f) => f.children.includes(child.id) && isAdopted(child, f) === adopted,
      )
      .flatMap((f) => f.parents),
  );
  return tree.people.filter((p) => ids.has(p.id));
}

// Ссылка FAMC должна оставаться стабильной при перестановке семей и при
// повторном экспорте. Используем имеющийся идентификатор, если он есть.
function familyId(tree: Tree, family: Family) {
  if (family.record?.id) return family.record.id;
  const used = new Set([
    ...tree.families.map((f) => f.record?.id),
    ...tree.people.map((p) => p.record?.id),
    ...(tree.records ?? []).map((r) => r.id),
  ]);
  let i = 1;
  while (used.has("@F" + i + "@")) i++;
  const id = "@F" + i + "@";
  family.record = { ...base(family, "FAM"), id };
  return id;
}

function adopt(tree: Tree, child: Person, family: Family) {
  const id = familyId(tree, family);
  child.record ??= individual(child);
  child.record.children.push(node("FAMC", id, [node("PEDI", "adopted")]));
}

export function linkRelative(
  tree: Tree,
  current: Person,
  added: Person,
  relation: string,
  partner: string,
) {
  const id = current.id;
  const families = tree.families;
  if (relation === "Супруги") {
    families.push({ parents: [id, added.id], children: [] });
  } else if (relation === "Брат или сестра") {
    // У родителей могут быть две отдельные записи без супружеской связи.
    const shared = families.filter(
      (f) => f.children.includes(id) && !isAdopted(current, f),
    );
    if (shared.length) {
      for (const f of shared) f.children.push(added.id);
    } else {
      families.push({ parents: [], children: [id, added.id] });
    }
  } else if (relation === "Ребёнок" || relation === "Приёмный ребёнок") {
    const family = families.find(
      (f) =>
        f.parents.includes(id) &&
        (partner ? f.parents.includes(partner) : f.parents.length === 1),
    );
    const target: Family = family ?? { parents: [id], children: [] };
    target.children.push(added.id);
    if (relation === "Приёмный ребёнок") adopt(tree, added, target);
    if (!family) families.push(target);
  } else if (relation === "Родитель" || relation === "Приёмный родитель") {
    const adopted = relation === "Приёмный родитель";
    const old = families.find(
      (f) =>
        f.children.includes(id) &&
        f.parents.length === 1 &&
        f.parents.includes(partner) &&
        isAdopted(current, f) === adopted,
    );
    if (old && old.children.length === 1) {
      old.parents.push(added.id);
      return;
    }
    // Новый родитель относится только к выбранному ребёнку.
    const family = {
      parents: [...(old?.parents ?? []), added.id],
      children: [id],
    };
    const link =
      old?.record?.id &&
      current.record?.children.find(
        (c) => c.tag === "FAMC" && c.value === old.record?.id,
      );
    if (old) old.children = old.children.filter((c) => c !== id);
    if (link) link.value = familyId(tree, family);
    else if (adopted) adopt(tree, current, family);
    families.push(family);
  }
}
