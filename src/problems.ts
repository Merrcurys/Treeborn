import { eventDate } from "./events";
import { isAdopted } from "./kinship";
import { type Tree, type Person, full } from "./tree";
import { bounds, localDate } from "./dates";
import { individual, base } from "./gedcom";
import { eventRows } from "./facts";
export function problems(t: Tree) {
  const rows: {
    p: Person;
    reason: string;
    description: string;
    group: string;
  }[] = [];
  const people = new Map(t.people.map((p) => [p.id, p]));
  const matches = new Map<string, Person>();
  const today = new Date(),
    now =
      today.getFullYear() * 10000 +
      (today.getMonth() + 1) * 100 +
      today.getDate();
  function report(
    p: Person,
    reason: string,
    description: string,
    group = "Даты",
  ) {
    rows.push({ p, reason, description, group });
  }
  function check(p: Person, events: ReturnType<typeof eventRows>) {
    const birth = bounds(p.born),
      death = bounds(p.died);
    for (const e of events) {
      const raw = e.date.trim();
      if (!raw) continue;
      const date = bounds(raw),
        text = e.title + " · " + localDate(raw, e.dateText);
      if (!date) {
        if (eventDate(raw)) continue;
        const range = raw.match(/^(?:BET (.+) AND (.+)|FROM (.+) TO (.+))$/i);
        if (range) {
          const from = bounds(range[1] || range[3]),
            to = bounds(range[2] || range[4]);
          if (!from || !to) report(p, "Проверьте границы периода", text);
          else if (from.lo > to.hi)
            report(p, "Конец периода раньше начала", text);
        }
        if (
          !/^(?:ABT|BEF|AFT|CAL|EST|INT|BET|FROM|TO|JULIAN|HEBREW|FRENCH_R|GREGORIAN|@#D|\()/.test(
            raw,
          )
        )
          report(p, "Проверьте формат даты", text);
        continue;
      }
      if (date.lo > now) report(p, "Дата в будущем", text);
      if (e.tag === "DEAT" && birth && date.hi < birth.lo)
        report(
          p,
          "Смерть раньше рождения",
          localDate(p.born, p.birthText) + " → " + localDate(raw, e.dateText),
        );
      else if (birth && date.hi < birth.lo)
        report(
          p,
          "Событие до рождения",
          text + " · род. " + localDate(p.born, p.birthText),
        );
      if (["CREM", "BURI"].includes(e.tag) && death && date.hi < death.lo)
        report(p, "Погребение раньше смерти", text);
      if (
        death &&
        date.lo > death.hi &&
        !["DEAT", "BIRT", "BURI", "CREM", "PROB", "EVEN", "FACT"].includes(
          e.tag,
        )
      )
        report(
          p,
          "Событие после смерти",
          text + " · ум. " + localDate(p.died, p.deathText),
        );
      if (birth && e.tag === "MARR" && date.hi < birth.lo + 120000)
        report(p, "Брак до 12 лет", text);
    }
  }
  for (const p of t.people) {
    const birth = bounds(p.born),
      death = bounds(p.died);
    check(p, eventRows(individual(p)));
    if (birth && death && death.lo > birth.hi + 1200000)
      report(
        p,
        "Возраст более 120 лет",
        localDate(p.born, p.birthText) + " — " + localDate(p.died, p.deathText),
      );
    const k =
      full(p).toLowerCase().replace(/ё/g, "е").trim() +
      "|" +
      (birth?.year ?? "");
    const other = matches.get(k);
    if (other && full(p))
      report(
        p,
        birth?.year
          ? "Совпадают имя и год рождения"
          : "Совпадает имя, год рождения неизвестен",
        full(other) + " · " + (birth?.year || "год неизвестен"),
        "Дубликаты",
      );
    else matches.set(k, p);
  }
  for (const f of t.families) {
    const events = eventRows(base(f, "FAM"));
    const marriage = bounds(events.find((e) => e.tag === "MARR")?.date || "");
    for (const id of f.parents) {
      const p = people.get(id);
      if (!p) continue;
      check(p, events);
      const birth = bounds(p.born),
        death = bounds(p.died);
      for (const e of events) {
        const d = bounds(e.date);
        if (marriage && d && e.tag === "DIV" && d.hi < marriage.lo)
          report(p, "Развод раньше брака", localDate(e.date, e.dateText));
      }
      for (const childId of f.children) {
        const child = people.get(childId);
        if (!child || isAdopted(child, f)) continue;
        const date = bounds(child.born);
        if (!date) continue;
        const text =
          full(child) + " · " + localDate(child.born, child.birthText);
        if (birth && date.hi <= birth.lo)
          report(p, "Ребёнок родился раньше родителя или в тот же день", text);
        else if (birth && date.hi < birth.lo + 120000)
          report(p, "Родителю меньше 12 лет", text);
        if (birth && date.lo > birth.hi + (p.sex === "F" ? 600000 : 900000))
          report(p, "Проверьте возраст родителя", text);
        if (death && date.lo > death.hi + (p.sex === "F" ? 0 : 10000))
          report(p, "Рождение ребёнка после смерти родителя", text);
      }
    }
  }
  return rows;
}
