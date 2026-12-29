import assert from "node:assert/strict";
import { kinship, kinshipStats } from "../src/kinship.ts";
import { layout } from "../src/layout.ts";

const person = (id, sex = "M") => ({ id: String(id), sex, name: String(id) });
const family = (parents, children) => ({
  parents: parents.map(String),
  children: children.map(String),
});
const t = {
  people: Array.from({ length: 16 }, (_, i) =>
    person(i, [1, 3, 7, 9, 10, 14].includes(i) ? "F" : "M"),
  ),
  families: [
    family([0, 1], [2, 3]),
    family([2], [4, 5]),
    family([3], [6]),
    family([4], [7, 8]),
    family([6], [9]),
    family([7], [10]),
    family([9], [11]),
    family([11], [12]),
    family([13, 14], [15]),
  ],
};
const stats = kinshipStats(t, "10", t.people);
assert.deepEqual([stats.close, stats.distant, stats.other], [2, 10, 4]);
assert.equal(stats.groups.reduce((n, group) => n + group.total, 0), 12);
assert.equal(stats.groups.find(g => g.title === "Двоюродные дедушки и бабушки").men, 1);
assert.equal(stats.groups.find(g => g.title === "Троюродные дяди и тёти").women, 1);
const labels = kinship(t, "10");
for (const [id, title] of Object.entries({
  0: "Прапрадед",
  2: "Прадед",
  4: "Дед",
  5: "Двоюродный дед",
  7: "Мать",
  8: "Дядя",
  9: "Троюродная тётя",
  10: "Я",
  11: "Четвероюродный брат",
  12: "Четвероюродный племянник",
}))
  assert.equal(labels.get(id), title);
assert(!labels.has("13"));
const pairs = {
  people: Array.from({ length: 14 }, (_, i) => person(i)),
  families: [
    family([0, 1], [4]),
    family([2, 3], [7]),
    family([4, 5], [8, 9]),
    family([6, 7], [10, 11]),
    family([9, 10], [12, 13]),
  ],
};
let seed = 123;
for (let i = 0; i < 100; i++) {
  for (let j = 13; j > 0; j--) {
    seed = (seed * 16807) % 2147483647;
    const k = seed % (j + 1);
    [pairs.people[j], pairs.people[k]] = [pairs.people[k], pairs.people[j]];
  }
  const { nodes } = layout(pairs, i % 2 === 0);
  const x = nodes.sort((a, b) => a.p.id - b.p.id).map((n) => n.x);
  assert((x[8] - x[9]) * (x[9] - x[10]) > 0);
  assert((x[11] - x[10]) * (x[10] - x[9]) > 0);
}
const g = layout(t);
assert(
  Math.max(...g.nodes.filter((n) => +n.p.id < 13).map((n) => n.x)) + 170 <
    Math.min(...g.nodes.filter((n) => +n.p.id >= 13).map((n) => n.x)),
);
console.log("kinship and layout ok");
const auntTree = {
  people: Array.from({ length: 8 }, (_, i) => person(i, i === 5 ? "F" : "M")),
  families: [
    family([0], [1, 2]),
    family([1], [3]),
    family([3], [4]),
    family([2], [5]),
    family([5, 6], [7]),
  ],
};
assert.equal(kinship(auntTree, "4").get("6"), "Муж двоюродной тёти");
const siblings = {
  people: Array.from({ length: 7 }, (_, i) => person(i)),
  families: [family([0, 1], [2, 3]), family([2], [4]), family([3], [5, 6])],
};
for (const reverse of [true, false]) {
  const { nodes } = layout(siblings, reverse);
  const x = (id) => nodes.find((n) => n.p.id === String(id)).x;
  assert(Math.abs(x(3) - (x(5) + x(6)) / 2) < 0.001);
  assert(Math.abs(x(4) - x(5)) >= 190);
}
for (const reverse of [false, true]) {
  const familyTree = layout(
    {
      people: [person(0), person(1), person(2)],
      families: [family([0], [1, 2])],
    },
    reverse,
  );
  const path = familyTree.lines[0].path;
  assert.equal((path.match(/Q/g) || []).length, 2);
  assert(!path.includes("NaN"));
}

const sides = {
  people: ["child", "dad", "p1", "m1", "uncle", "aunt"]
    .map((id) => person(id, "M"))
    .concat(["mom", "p2", "m2", "sister"].map((id) => person(id, "F"))),
  families: [
    family(["mom", "dad"], ["child", "sister"]),
    family(["m2", "m1"], ["mom", "aunt"]),
    family(["p2", "p1"], ["uncle", "dad"]),
  ],
};
const colors = new Map(sides.people.map((p) => [p.id, p.sex]));
for (let run = 0; run < 8; run++) {
  sides.people.push(sides.people.shift());
  sides.families.reverse();
  const g = layout(sides, run % 2 === 0, colors);
  const x = (id) => g.nodes.find((n) => n.p.id === id).x;
  assert.ok(x("dad") < x("mom"));
  assert.ok(x("p1") < x("p2") && x("p2") < x("m1") && x("m1") < x("m2"));
  assert.ok(x("uncle") < x("dad") && x("mom") < x("aunt"));
  const line = g.lines.find((l) => l.ids.includes("child"));
  assert.deepEqual(
    new Set(line.segments.slice(2).map((s) => s.id)),
    new Set(["child", "sister"]),
  );
  assert.ok(line.segments.every((s) => !s.shared && !s.d.includes("NaN")));
}
const solo = layout(
  { ...sides, families: [family(["mom", "dad"], ["child"])] },
  false,
  colors,
);
assert.deepEqual(
  solo.lines[0].segments.slice(2).map((s) => s.id),
  ["child"],
);
console.log("Отец слева, мать справа, отдельные пути детей");

const remarried = {
  root: "me",
  people: ["father", "otherHusband", "me", "son", "grandpa", "unrelated"]
    .map((id) => person(id))
    .concat(
      ["mother", "otherWife", "left", "right", "grandma"].map((id) =>
        person(id, "F"),
      ),
    ),
  families: [
    family(["otherWife", "father"], ["left"]),
    family(["mother", "otherHusband"], ["right"]),
    family(["mother", "father"], ["me"]),
    family(["grandma", "grandpa"], ["father"]),
    family(["me"], ["son"]),
  ],
};
for (let run = 0; run < 12; run++) {
  remarried.people.push(remarried.people.shift());
  remarried.families.reverse();
  for (const f of remarried.families) f.parents.reverse();
  for (const root of ["me", "son", "left", "right"]) {
    const graph = layout({ ...remarried, root }, run % 2 === 0);
    const x = (id) => graph.nodes.find((n) => n.p.id === id).x;
    const order = (...ids) => {
      for (let i = 1; i < ids.length; i++)
        assert.ok(
          x(ids[i]) - x(ids[i - 1]) >= 190,
          root + " / " + ids.join(" "),
        );
    };
    if (root === "left" || root === "right") {
      order("otherHusband", "mother", "father", "otherWife");
      order("right", "me", "left");
    } else {
      order("otherWife", "father", "mother", "otherHusband");
      order("left", "me", "right");
      for (const [a, b, child] of [
        ["otherWife", "father", "left"],
        ["father", "mother", "me"],
        ["mother", "otherHusband", "right"],
      ]) {
        assert.ok(Math.abs((x(a) + x(b)) / 2 - x(child)) < 0.001);
        assert.ok(graph.hearts.some((h) => Math.abs(h.x - x(child)) < 0.001));
      }
    }
  }
}
console.log("Другие браки и дети по сторонам выбранной семьи");

// Фильтр «Прямые родственники и их дети» скрывает других супругов.
const hidden = new Set(["otherWife", "otherHusband"]);
const filtered = layout({
  ...remarried,
  people: remarried.people.filter((p) => !hidden.has(p.id)),
  families: remarried.families.map((f) =>
    family(
      f.parents.filter((id) => !hidden.has(id)),
      f.children,
    ),
  ),
});
const childX = (id) => filtered.nodes.find((n) => n.p.id === id).x;
assert.ok(childX("left") < childX("me") && childX("me") < childX("right"));

// Бывшие супруги без детей тоже должны оставаться на своей стороне.
const extra = layout({
  ...remarried,
  people: [...remarried.people, person("wife2", "F"), person("husband2")],
  families: [
    family(["father", "wife2"], []),
    ...remarried.families,
    family(["mother", "husband2"], []),
  ],
});
const partnerX = (id) => extra.nodes.find((n) => n.p.id === id).x;
for (const wife of ["wife2", "otherWife"])
  assert.ok(partnerX(wife) < partnerX("father"));
for (const husband of ["husband2", "otherHusband"])
  assert.ok(partnerX(husband) > partnerX("mother"));
