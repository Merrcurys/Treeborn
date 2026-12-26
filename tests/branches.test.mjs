import assert from "node:assert/strict";
import { kinship } from "../src/kinship.ts";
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
