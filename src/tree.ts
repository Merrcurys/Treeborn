export const labels = {
  BIRT: "Рождение",
  DEAT: "Смерть",
  BURI: "Захоронение",
  RESI: "Проживание",
  EDUC: "Учёба",
  OCCU: "Работа",
  EVEN: "Событие",
  MARR: "Брак",
  CHR: "Крещение",
  CREM: "Кремация",
};
export type Kind = keyof typeof labels;
export type Point = [number, number];
export type Site = {
  kind: Kind;
  place: string;
  date: string;
  value?: string;
  type?: string;
  point?: Point;
};
export type Person = {
  id: string;
  name: string;
  last: string;
  job?: string;
  maiden?: string;
  sex: string;
  born: string;
  died: string;
  place: string;
  birthPoint?: Point;
  deathPlace?: string;
  deathPoint?: Point;
  sites?: Site[];
  note: string;
  files: File[];
};
export type Family = { parents: string[]; children: string[]; sites?: Site[] };
export type Tree = {
  root?: string;
  title: string;
  people: Person[];
  families: Family[];
};
export function blank(): Person {
  return {
    id: crypto.randomUUID(),
    name: "",
    last: "",
    sex: "U",
    born: "",
    died: "",
    place: "",
    note: "",
    files: [],
  };
}
export const photo = (f: File) =>
  /^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(f.type);
export const full = (p: Person) => [p.name, p.last].filter(Boolean).join(" ");
export const year = (d: string) => d.match(/\d{4}/)?.[0] || d;
export function years(p: Person) {
  return p.died
    ? (year(p.born) || "?") + " – " + (p.died === "Y" ? "?" : year(p.died))
    : p.born
      ? "р. " + year(p.born)
      : "Даты неизвестны";
}
export async function demo(): Promise<Tree> {
  const img = new Image();
  img.src = "/family.png";
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 300;
  const people: Person[] = [];
  for (const line of [
    "Иван Волков 1927 2003",
    "Нина Волкова 1930 2015",
    "Пётр Орлов 1929 2009",
    "Вера Орлова 1933 2018",
    "Сергей Волков 1960",
    "Елена Волкова 1964",
    "Виктор Смирнов 1961",
    "Ольга Смирнова 1966",
    "Анна Волкова 1988",
    "Алексей Волков 1991",
    "Мария Смирнова 1993",
    "Дмитрий Смирнов 1996",
    "Михаил Волков 2016",
    "София Волкова 2019",
  ]) {
    const i = people.length,
      [name, last, born, died = ""] = line.split(" ");
    const w = img.width / 4;
    canvas
      .getContext("2d")!
      .drawImage(img, (i % 4) * w, Math.floor(i / 4) * w, w, w, 0, 0, 300, 300);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/jpeg", 0.92),
    );
    people.push({
      ...blank(),
      id: "I" + i,
      name,
      last,
      born,
      died,
      sex: last.endsWith("а") ? "F" : "M",
      place: i < 6 ? "Ярославль" : "Москва",
      files: [new File([blob], name + ".jpg", { type: blob.type })],
    });
  }
  return {
    title: "Семья Волковых",
    root: "I9",
    people,
    families: [
      [0, 1, 4],
      [2, 3, 7],
      [4, 5, 8, 9],
      [6, 7, 10, 11],
      [9, 10, 12, 13],
    ].map((a) => ({
      parents: a.slice(0, 2).map((i) => "I" + i),
      children: a.slice(2).map((i) => "I" + i),
    })),
  };
}
export { layout } from "./layout";
