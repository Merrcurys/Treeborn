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
  BAPM: "Крещение (баптизм)",
  DIV: "Развод",
  CREM: "Кремация",
};
export type Kind = keyof typeof labels;
export type Point = [number, number];
export type Site = {
  index?: number;
  kind: Kind;
  place: string;
  date: string;
  dateText?: string;
  value?: string;
  type?: string;
  point?: Point;
};
export type RecordNode = {
  tag: string;
  value: string;
  children: RecordNode[];
  dateText?: string;
  id?: string;
};
export type MediaInfo = {
  date: string;
  place: string;
  faces: { person: string; x: number; y: number }[];
};
export type Attachment = {
  info?: MediaInfo;
  id: string;
  file: File;
  document: boolean;
  note?: string;
};
// x и y — доли доступного сдвига по соответствующей оси.
export type Crop = { id: string; x: number; y: number; zoom: number };
export type Person = {
  record?: RecordNode;
  id: string;
  name: string;
  patronymic?: string;
  last: string;
  job?: string;
  maiden?: string;
  sex: string;
  born: string;
  died: string;
  birthText?: string;
  deathText?: string;
  place: string;
  birthPoint?: Point;
  deathPlace?: string;
  deathPoint?: Point;
  sites?: Site[];
  note: string;
  files: Attachment[];
  portrait?: Crop;
};
export type Family = {
  record?: RecordNode;
  parents: string[];
  children: string[];
  sites?: Site[];
};
export type Tree = {
  root?: string;
  header?: RecordNode;
  records?: RecordNode[];
  linkedFiles?: Record<string, Attachment>;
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
export function attachment(file: File): Attachment {
  return { id: crypto.randomUUID(), file, document: !photo(file) };
}
export function centered(id: string): Crop {
  return { id, x: 0.5, y: 0.5, zoom: 1 };
}
export function avatarFile(p: Person) {
  return p.files.find((a) => a.id === p.portrait?.id && photo(a.file))?.file;
}
// В старых деревьях имя и отчество объединены. Двойные имена без
// характерного окончания отчества сохраняем в одном поле.
export function splitGiven(raw: string, explicit?: string) {
  const text = raw.trim();
  if (explicit) {
    const suffix = " " + explicit;
    return {
      name:
        text === explicit
          ? ""
          : text.endsWith(suffix)
            ? text.slice(0, -suffix.length)
            : text,
      patronymic: explicit,
    };
  }
  const m = text.match(
    /^(.+?)\s+([а-яё-]+(?:ич|вна|ична|инична)|[а-яё-]+\s+(?:оглы|кызы))$/iu,
  );
  return m ? { name: m[1], patronymic: m[2] } : { name: text, patronymic: "" };
}
export const givenName = (p: Pick<Person, "name" | "patronymic">) =>
  [p.name, p.patronymic].filter(Boolean).join(" ");
export const full = (p: Person) =>
  [givenName(p), p.last].filter(Boolean).join(" ");
export const sexText = (sex: string) =>
  sex === "M" ? "Мужской" : sex === "F" ? "Женский" : "Неизвестно";
export const year = (d: string) => d.match(/\d{4}/)?.[0] || d;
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
    const picture = attachment(
      new File([blob], name + ".jpg", { type: blob.type }),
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
      files: [picture],
      portrait: centered(picture.id),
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
