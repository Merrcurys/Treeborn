<script lang="ts">
  import { full, year, type Tree } from "./tree";
  import { connections, eventDate } from "./events";
  import { filterTree } from "./view";
  import {
    LayoutDashboard,
    UsersRound,
    Heart,
    Layers,
    CalendarDays,
  } from "@lucide/svelte";
  let { tree, root }: { tree: Tree; root: string } = $props();
  let tab = $state(0),
    scope = $state(0);
  let links = $derived(connections(tree, root));
  let subset = $derived(
    scope
      ? filterTree(
          tree,
          new Set(
            [links.blood, links.ancestors, links.descendants][scope - 1].keys(),
          ),
        )
      : tree,
  );
  let people = $derived(subset.people);
  let dead = $derived(people.filter((p) => p.died));
  let men = $derived(people.filter((p) => p.sex === "M")),
    women = $derived(people.filter((p) => p.sex === "F"));
  let ancestors = $derived(
    [...links.ancestors]
      .map(([id, d]) => ({ p: tree.people.find((p) => p.id === id)!, d }))
      .filter((a) => people.includes(a.p)),
  );
  let open = $derived(
    ancestors.filter((a) => (links.up.get(a.p.id)?.size || 0) < 2),
  );
  let depth = $derived.by(() => {
    const counts = new Map<string, number>(),
      active = new Set<string>(),
      ids = new Set(people.map((p) => p.id));
    function level(id: string): number {
      if (!ids.has(id) || active.has(id)) return 0;
      if (counts.has(id)) return counts.get(id)!;
      active.add(id);
      const n = 1 + Math.max(0, ...Array.from(links.up.get(id) ?? [], level));
      active.delete(id);
      counts.set(id, n);
      return n;
    }
    return Math.max(0, ...people.map((p) => level(p.id)));
  });
  function rank(values: string[]) {
    const map = new Map<string, number>();
    for (const v of values) if (v?.trim()) map.set(v, (map.get(v) || 0) + 1);
    return [...map].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"),
    );
  }
  let born = $derived(
    people
      .filter((p) => Number(year(p.born)))
      .sort((a, b) => +year(a.born) - +year(b.born)),
  );
  let years = $derived(
    people.flatMap((p) => [+year(p.born), +year(p.died)]).filter(Boolean),
  );
  let buckets = $derived(
    [...new Set(years.map((y) => Math.floor(y / 10) * 10))]
      .sort((a, b) => a - b)
      .map((y) => ({
        y,
        b: born.filter((p) => Math.floor(+year(p.born) / 10) * 10 === y).length,
        d: dead.filter((p) => Math.floor(+year(p.died) / 10) * 10 === y).length,
      })),
  );
  let max = $derived(Math.max(1, ...buckets.flatMap((a) => [a.b, a.d])));
  let ages = $derived(
    dead
      .flatMap((p) => {
        const a = eventDate(p.born),
          b = eventDate(p.died);
        return a?.year && b?.year && b.year >= a.year
          ? [{ p, age: b.year - a.year - Number(b.key < a.key) }]
          : [];
      })
      .filter((v) => v.age >= 0)
      .sort((a, b) => b.age - a.age),
  );
  let children = $derived(
    people
      .map((p) => ({
        p,
        n: new Set(
          subset.families
            .filter((f) => f.parents.includes(p.id))
            .flatMap((f) => f.children),
        ).size,
      }))
      .sort((a, b) => b.n - a.n),
  );
  let first = $derived(people.map((p) => p.name.split(" ")[0]));
  let records = $derived([
    ["Первое рождение", born[0], year(born[0]?.born || "")],
    ["Последнее рождение", born.at(-1), year(born.at(-1)?.born || "")],
    ["Самая долгая жизнь по полным датам", ages[0]?.p, ages[0]?.age],
    [
      "Больше всего детей",
      children[0]?.n ? children[0].p : undefined,
      children[0]?.n,
    ],
  ] as const);
  let completion = $derived([
    ["Дата рождения", people.filter((p) => p.born).length, people.length],
    ["Место рождения", people.filter((p) => p.place).length, people.length],
    ["Дата смерти", dead.filter((p) => p.died !== "Y").length, dead.length],
    ["Занятие", people.filter((p) => p.job).length, people.length],
    [
      "Фотография",
      people.filter((p) => p.files.some((a) => !a.document)).length,
      people.length,
    ],
    ["Заметки", people.filter((p) => p.note).length, people.length],
  ] as const);
</script>

{#snippet ranking(title: string, values: string[], limit = Infinity)}
  <div class="surface">
    <h3>{title}</h3>
    {#each rank(values).slice(0, limit) as [key, n]}<div class="metric">
        <span>{key}</span><progress
          value={n}
          max={Math.max(1, values.filter(Boolean).length)}
        ></progress><b>{n}</b>
      </div>{:else}<small>Нет данных</small>{/each}
  </div>
{/snippet}
<main class="workspace summary">
  <div class="row wrap">
    <div>
      <h2><LayoutDashboard /> Сводка</h2>
      <small>{tree.title} · {people.length} чел.</small>
    </div>
    <div class="seg">
      {#each ["Все", "Кровные родственники", "Предки", "Потомки"] as title, i}<button
          aria-pressed={scope === i}
          onclick={() => (scope = i)}
        >
          {title}
        </button>{/each}
    </div>
  </div>
  <div class="tabs">
    {#each ["Обзор", "Предки", "Население", "Имена", "Места", "Занятия"] as title, i}<button
        aria-pressed={tab === i}
        onclick={() => (tab = i)}
      >
        {title}
      </button>{/each}
  </div>
  {#if tab === 0}
    <div class="grid four">
      {#each [["Персоны", people.length, UsersRound], ["Семьи", subset.families.length, Heart], ["Поколения", depth, Layers], ["Охват лет", years.length ? Math.min(...years) + "–" + Math.max(...years) : "—", CalendarDays]] as const as [title, value, Icon]}
        <div class="surface">
          <div class="row">{title}<Icon /></div>
          <strong>{value}</strong>
        </div>{/each}
    </div>
    <div class="grid wide">
      <div class="surface">
        <h3>Рождения и смерти по десятилетиям</h3>
        <small>Зелёный — рождения, серый — смерти</small>
        <div class="chart">
          {#each buckets as a}<div
              title={a.y +
                "–" +
                (a.y + 9) +
                " · рождений " +
                a.b +
                ", смертей " +
                a.d}
            >
              <div class="up">
                <b style:height={(a.b / max) * 100 + "%"}></b>
              </div>
              <div class="down">
                <b style:height={(a.d / max) * 100 + "%"}></b>
              </div>
              {a.y}
            </div>{:else}<p>Нет известных дат</p>{/each}
        </div>
      </div>
      <div class="surface">
        <h3>Заполненность данных</h3>
        {#each completion as [title, n, total]}<div class="metric">
            <span>{title}</span><progress value={n} max={total || 1}
            ></progress>{n} / {total}
          </div>{/each}
      </div>
    </div>
    <div class="grid three">
      {@render ranking(
        "Частые фамилии",
        people.map((p) => p.last),
        7,
      )}{@render ranking("Частые имена", first, 7)}{@render ranking(
        "Места рождения",
        people.map((p) => p.place),
        7,
      )}
    </div>
    <h3>Рекорды</h3>
    <div class="grid four">
      {#each records as [title, p, value]}<div class="surface">
          {title}<strong>{p ? value : "—"}</strong>{p ? full(p) : ""}
        </div>{/each}
    </div>
  {:else if tab === 1}
    <div class="grid two">
      <div class="surface">
        <h3>Известные предки · {ancestors.length}</h3>
        {#each [...new Set(ancestors.map((a) => a.d))] as d}
          <div class="metric">
            <span>
              {["", "Родители", "Бабушки и дедушки", "Прабабушки и прадедушки"][
                d
              ] || d + "-е поколение"}
            </span><progress
              value={ancestors.filter((a) => a.d === d).length}
              max={2 ** d}
            ></progress>{ancestors.filter((a) => a.d === d).length} / {2 ** d}
          </div>{:else}<small>Нет предков в выборке</small>{/each}
      </div>
      <div class="surface">
        <h3>Где продолжить поиск · {open.length}</h3>
        {#each open as a}<p class="row">
            {full(a.p)}<small>
              {links.up.has(a.p.id)
                ? "Известен один родитель"
                : "Родители неизвестны"}
            </small>
          </p>{/each}
      </div>
    </div>
  {:else if tab === 2}
    <div class="grid four">
      {#each [["Мужчины", men.length], ["Женщины", women.length], ["Без отметки о смерти", people.length - dead.length], ["Умершие", dead.length]] as item}<div
          class="surface"
        >
          {item[0]}<strong>{item[1]}</strong>
        </div>{/each}
    </div>
    <div class="grid two">
      {@render ranking(
        "Возраст смерти по полным датам",
        ages.map((a) => String(a.age)),
      )}{@render ranking(
        "Месяцы рождения",
        people.flatMap((p) => {
          const d = eventDate(p.born);
          return d
            ? [
                new Date(2000, d.month - 1, 1).toLocaleString("ru", {
                  month: "long",
                }),
              ]
            : [];
        }),
      )}
    </div>
  {:else if tab === 3}<div class="grid three">
      {@render ranking(
        "Фамилии",
        people.map((p) => p.last),
      )}{@render ranking(
        "Мужские имена",
        men.map((p) => p.name.split(" ")[0]),
      )}{@render ranking(
        "Женские имена",
        women.map((p) => p.name.split(" ")[0]),
      )}
    </div>
  {:else if tab === 4}{@render ranking(
      "Места рождения",
      people.map((p) => p.place),
    )}
  {:else}{@render ranking(
      "Занятия",
      people.map((p) => p.job || ""),
    )}{/if}
</main>

<style>
  .tabs {
    display: flex;
    gap: 8px;
    overflow: auto;
    border-bottom: 1px solid var(--stroke);
    margin: 18px 0;
  }
  .tabs button {
    border-radius: 0;
    padding: 14px;
  }
  .tabs [aria-pressed="true"] {
    border-bottom: 3px solid #53a492;
  }
  .grid {
    display: grid;
    gap: 16px;
    margin-bottom: 16px;
    align-items: stretch;
  }
  .four {
    grid-template-columns: repeat(4, 1fr);
  }
  .three {
    grid-template-columns: repeat(3, 1fr);
  }
  .wide {
    grid-template-columns: 2fr 1fr;
  }
  .two {
    grid-template-columns: 1fr 1fr;
  }
  strong {
    font-size: 27px;
    margin: 9px 0;
    display: block;
  }
  .metric {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) 1fr auto;
    align-items: center;
    font-size: 13px;
    gap: 12px;
    padding: 10px 0;
  }
  progress {
    width: 100%;
    accent-color: #58a793;
    height: 13px;
  }
  .chart {
    display: flex;
    overflow: auto;
    margin-top: 22px;
    font-size: 11px;
    text-align: center;
  }
  .chart > div {
    flex: 1;
    min-width: 32px;
  }
  .up,
  .down {
    height: 105px;
    display: flex;
    justify-content: center;
  }
  .up {
    align-items: flex-end;
    border-bottom: 1px solid var(--stroke);
  }
  .chart b {
    display: block;
    width: 70%;
    background: #59a592;
    border-radius: 4px 4px 0 0;
  }
  .down b {
    background: #939cab;
    border-radius: 0 0 4px 4px;
  }
  @media (max-width: 940px) {
    .grid {
      grid-template-columns: 1fr;
    }
    .four {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
