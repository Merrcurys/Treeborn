import type { Person } from "./tree";

export type NameField = "last" | "patronymic" | "maiden";

function matchCase(sample: string, word: string) {
  if (sample === sample.toUpperCase()) return word.toUpperCase();
  if (sample === sample.toLowerCase()) return word;
  return word[0].toUpperCase() + word.slice(1);
}

// Меняем только узнаваемые парные формы. Иванчук, Седых и Шевченко
// остаются одинаковыми у сына и дочери.
export function surnameFor(surname: string, sex: string) {
  if (sex !== "M" && sex !== "F") return "";
  return surname.trim().replace(/[а-яё]+/giu, (part) => {
    const s = part.toLowerCase();
    let result = s;
    if (sex === "F") {
      if (/(?:ов|ев|ёв|ин|ын)$/.test(s)) result += "а";
      else if (/(?:ый|ой|[гкхжчшщ]ий)$/.test(s)) result = s.slice(0, -2) + "ая";
      else if (/ий$/.test(s)) result = s.slice(0, -2) + "яя";
    } else {
      if (/(?:ова|ева|ёва|ина|ына)$/.test(s)) result = s.slice(0, -1);
      else if (/яя$/.test(s)) result = s.slice(0, -2) + "ий";
      else if (/ая$/.test(s)) {
        const ending =
          /(?:толст|больш|прост|молод|сед|глух|полев|лесн|морск|донск|тверск|городск|крут|золот)ая$/.test(
            s,
          )
            ? "ой"
            : /[гкхжчшщ]ая$/.test(s)
              ? "ий"
              : "ый";
        result = s.slice(0, -2) + ending;
      }
    }
    return result === s ? part : matchCase(part, result);
  });
}

const special: Record<string, [string, string]> = {
  павел: ["павлович", "павловна"],
  лев: ["львович", "львовна"],
  пётр: ["петрович", "петровна"],
  яков: ["яковлевич", "яковлевна"],
  илья: ["ильич", "ильинична"],
  никита: ["никитич", "никитична"],
  фома: ["фомич", "фоминична"],
  кузьма: ["кузьмич", "кузьминична"],
  лука: ["лукич", "лукинична"],
  савва: ["саввич", "саввична"],
};

export function patronymicFor(given: string, sex: string) {
  if (sex !== "M" && sex !== "F") return "";
  const name = given.trim().split(/\s+/)[0];
  const s = name.toLowerCase();
  if (!/^[а-яё]{2,}$/.test(s)) return "";
  const son = sex === "M";
  if (special[s]) return matchCase(name, special[s][son ? 0 : 1]);
  const soft = son ? "евич" : "евна";
  let result = "";
  if (s.endsWith("ий")) {
    const stem =
      /^(?:дмитрий|георгий|леонтий|иннокентий|викентий|игнатий|дементий|лаврентий|прокопий|артемий|меркурий)$/.test(
        s,
      )
        ? s.slice(0, -1)
        : s.slice(0, -2) + "ь";
    result = stem + soft;
  } else if (/[йь]$/.test(s)) result = s.slice(0, -1) + soft;
  else if (/[жчшщц]$/.test(s)) result = s + soft;
  else if (/[бвгдзклмнпрстфх]$/.test(s)) result = s + (son ? "ович" : "овна");
  return result ? matchCase(name, result) : "";
}

export function nameSuggestions(
  relation: string,
  sex: string,
  current: Person,
  partner?: Person,
): Record<NameField, string> {
  const values = { last: "", maiden: "", patronymic: "" };
  if (relation === "Ребёнок") {
    const father = [current, partner].find((p) => p?.sex === "M");
    const familyName = father?.last || current.last || partner?.last || "";
    values.last = surnameFor(familyName, sex);
    if (sex === "F") values.maiden = values.last;
    if (father) values.patronymic = patronymicFor(father.name, sex);
  } else if (relation === "Брат или сестра") {
    values.last = surnameFor(
      partner?.last || current.maiden || current.last,
      sex,
    );
    if (sex === "F") values.maiden = values.last;
    if (partner) values.patronymic = patronymicFor(partner.name, sex);
  } else if (relation === "Родитель") {
    values.last = surnameFor(
      partner?.last || current.maiden || current.last,
      sex,
    );
  }
  return values;
}
