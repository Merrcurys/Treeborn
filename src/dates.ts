import {
  eventDate,
  normalizedDate,
  monthWords,
  monthCodes as months,
} from "./events";
const pad = (n: number) => String(n).padStart(2, "0");
const prefixes = [
  ["FROM", "С"],
  ["BEF", "До"],
  ["AFT", "После"],
  ["ABT", "Около"],
  ["EST", "Предположительно"],
  ["CAL", "По расчёту"],
  ["INT", "По толкованию"],
  ["TO", "По"],
] as const;

function displayPart(raw: string, prefix = "") {
  const d = eventDate(raw);
  if (d)
    return (
      pad(d.day) +
      "." +
      pad(d.month) +
      (d.year ? "." + String(d.year).padStart(4, "0") : "")
    );
  const month = normalizedDate(raw).match(/^([A-Z]{3})\s+(\d{4})$/i);
  if (month && months.includes(month[1].toUpperCase())) {
    const form =
      prefix === "BET"
        ? 2
        : ["FROM", "ABT", "BEF", "AFT"].includes(prefix)
          ? 1
          : 0;
    return monthWords[months.indexOf(month[1])][form] + " " + month[2];
  }
  return raw
    .replace(/\b(\d{1,2}) ([A-Z]{3}) (\d{4})\b/gi, (s, d, m, y) => {
      const index = months.indexOf(m.toUpperCase());
      return index < 0 ? s : pad(+d) + "." + pad(index + 1) + "." + y;
    })
    .replace(/\b(\d{4})-(\d\d)-(\d\d)\b/g, "$3.$2.$1");
}
// При переносе из старых программ латинские буквы иногда заменяли
// похожими кириллическими. Нормализуем только префикс перед датой.
function normalizePrefix(raw: string) {
  return raw
    .trim()
    .replace(/^[AА][BВ][TТ]\.?\s*(?=\d|[A-Z]{3}\s+\d|[а-яё]+\s+\d)/iu, "ABT ");
}
export function localDate(raw: string, typed?: string) {
  if (!raw || raw === "Y") return "";
  if (typeof typed === "string" && typed && gedDate(typed) === raw)
    return typed;
  const text = normalizePrefix(raw);
  const between = text.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i);
  if (between)
    return (
      "Между " +
      displayPart(between[1], "BET") +
      " и " +
      displayPart(between[2], "BET")
    );
  const range = text.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/i);
  if (range)
    return (
      "С " + displayPart(range[1], "FROM") + " по " + displayPart(range[2])
    );
  for (const [code, label] of prefixes) {
    const m = text.match(new RegExp("^" + code + "\\s+(.+)$", "i"));
    if (m) return label + " " + displayPart(m[1], code);
  }
  return displayPart(text);
}
function encodePart(text: string) {
  const parsed = eventDate(text);
  if (parsed?.year)
    return (
      parsed.day +
      " " +
      months[parsed.month - 1] +
      " " +
      String(parsed.year).padStart(4, "0")
    );
  const normalized = normalizedDate(text);
  if (
    /^[A-Z]{3} \d{4}$/.test(normalized) &&
    months.includes(normalized.slice(0, 3))
  )
    return normalized;
  return text.replace(
    /\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b|\b\d{4}-\d\d-\d\d\b/g,
    (s) => {
      const d = eventDate(s);
      return d
        ? d.day +
            " " +
            months[d.month - 1] +
            " " +
            String(d.year).padStart(4, "0")
        : s;
    },
  );
}
export function gedDate(raw: string) {
  const text = normalizePrefix(raw);
  const between = text.match(/^(?:между|BET)\s+(.+?)\s+(?:и|AND)\s+(.+)$/i);
  if (between)
    return "BET " + encodePart(between[1]) + " AND " + encodePart(between[2]);
  const range = text.match(/^(?:с|FROM)\s+(.+?)\s+(?:по|TO)\s+(.+)$/i);
  if (range)
    return "FROM " + encodePart(range[1]) + " TO " + encodePart(range[2]);
  for (const [code, label] of prefixes) {
    const m = text.match(
      new RegExp("^(?:" + label + "|" + code + ")\\s+(.+)$", "i"),
    );
    if (m) return code + " " + encodePart(m[1]);
  }
  return encodePart(text);
}
// Если человек сам набрал служебное обозначение, оставляем его
// написание в локальном дереве. В GEDCOM по-прежнему идёт значение DATE.
export function dateInput(input: string, original = "", typed?: string) {
  if (input === localDate(original, typed))
    return { date: original, dateText: typed };
  const text = input.trim();
  const date = gedDate(text);
  const explicit = /^(?:ABT|BEF|AFT|BET|CAL|EST|INT|FROM|TO)\s/i.test(
    normalizePrefix(text),
  );
  return { date, dateText: explicit ? text : undefined };
}
export function visibleDate(date: string) {
  return /^(?:Y|[\s?–—-]+)$/i.test(date) ? "" : date.trim();
}
export function lifeDates(born: string, died: string) {
  const start = visibleDate(born),
    end = visibleDate(died);
  if (start && end) return start + " – " + end;
  return end ? "ум. " + end : start;
}
export function bounds(raw: string) {
  const text = normalizedDate(raw);
  const d = eventDate(text);
  if (d?.year) {
    const key = d.year * 10000 + d.month * 100 + d.day;
    return { lo: key, hi: key, year: d.year };
  }
  const m = text.match(/^(?:([A-Z]{3}) )?(\d{4})$/);
  if (m && (!m[1] || months.includes(m[1])) && +m[2]) {
    const year = +m[2],
      month = months.indexOf(m[1]) + 1;
    return {
      year,
      lo: year * 10000 + (month || 1) * 100 + 1,
      hi:
        year * 10000 +
        (month || 12) * 100 +
        (month ? new Date(year, month, 0).getDate() : 31),
    };
  }
}
export function sortDate(raw: string) {
  return (
    bounds(raw)?.lo ?? (Number(raw.match(/\d{4}/)?.[0]) * 10000 || Infinity)
  );
}
