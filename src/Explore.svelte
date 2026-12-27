<script lang="ts">
  import FamilyMap from "./FamilyMap.svelte";
  import { full, type Person, type Tree } from "./tree";
  import { connections, eventDate } from "./events";
  import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    List,
    Cake,
    Flower2,
    Heart,
  } from "@lucide/svelte";
  import { base } from "./gedcom";
  import { eventRows } from "./facts";
  let {
    tree,
    root,
    mode,
    persist,
    open,
  }: {
    tree: Tree;
    root: string;
    mode: string;
    persist: () => void;
    open: (p: Person) => void;
  } = $props();
  const today = new Date();
  let year = $state(today.getFullYear()),
    month = $state(today.getMonth() + 1),
    scope = $state(0),
    kind = $state(""),
    list = $state(false);
  const months = [
    "Весь год",
    "Январь",
    "Февраль",
    "Март",
    "Апрель",
    "Май",
    "Июнь",
    "Июль",
    "Август",
    "Сентябрь",
    "Октябрь",
    "Ноябрь",
    "Декабрь",
  ];
  let links = $derived(connections(tree, root));
  let relatives = $derived(
    [null, links.blood, links.ancestors, links.descendants][scope],
  );
  let first = $derived((new Date(year, month - 1, 1).getDay() + 6) % 7);
  let days = $derived(new Date(year, month, 0).getDate());
  let events = $derived.by(() => {
    const people = new Map(tree.people.map((p) => [p.id, p]));
    const entries = tree.people.flatMap((p) => [
      { p, raw: p.born, k: "Рождение", name: full(p) },
      { p, raw: p.died, k: "Смерть", name: full(p) },
    ]);
    for (const f of tree.families) {
      const parents = f.parents
        .map((id) => people.get(id))
        .filter((p): p is Person => !!p);
      const p = parents.find((p) => !relatives || relatives.has(p.id));
      if (p)
        for (const e of eventRows(base(f, "FAM")))
          if (e.tag === "MARR")
            entries.push({
              p,
              raw: e.date,
              k: "Брак",
              name: parents.map(full).join(" и "),
            });
    }
    return entries
      .flatMap((e) => {
        const d = eventDate(e.raw);
        return d &&
          (!month || month === d.month) &&
          (!kind || kind === e.k) &&
          (!relatives || relatives.has(e.p.id)) &&
          (!d.year || d.year <= year)
          ? [{ ...e, ...d }]
          : [];
      })
      .sort((a, b) => a.key - b.key || a.year - b.year);
  });
  function move(dir: number) {
    const d = new Date(year, month - 1 + dir, 1);
    year = d.getFullYear();
    month = d.getMonth() + 1;
  }
  function reset() {
    year = today.getFullYear();
    month = today.getMonth() + 1;
  }
</script>

<main class="workspace">
  {#if mode === "Календарь"}
    <div class="row wrap">
      <h2><CalendarDays /> Календарь · {year}</h2>
      <div class="seg">
        <button
          aria-pressed={!list}
          onclick={() => {
            list = false;
            if (!month) reset();
          }}
        >
          <CalendarDays /> Месяц
        </button><button
          aria-pressed={list}
          onclick={() => {
            list = true;
            month = 0;
          }}
        >
          <List /> Список
        </button>
      </div>
    </div>
    <div class="filters">
      <button
        class="border"
        title="Предыдущий месяц"
        disabled={!month}
        onclick={() => move(-1)}
      >
        <ChevronLeft />
      </button>
      <select aria-label="Месяц" bind:value={month}>
        {#each months as m, i}{#if i || list}<option value={i}>
              {m}
            </option>{/if}{/each}
      </select>
      <button
        class="border"
        title="Следующий месяц"
        disabled={!month}
        onclick={() => move(1)}
      >
        <ChevronRight />
      </button>
      <button class="border" onclick={reset}>Сегодня</button>
      <div class="seg">
        {#each ["Все", "Кровные родственники", "Предки", "Потомки"] as title, i}<button
            aria-pressed={scope === i}
            onclick={() => (scope = i)}
          >
            {title}
          </button>{/each}
      </div>
      <select aria-label="Событие" bind:value={kind}>
        <option value="">Все события</option><option value="Рождение">
          Дни рождения
        </option><option value="Смерть">Даты смерти</option><option
          value="Брак"
        >
          Годовщины брака
        </option>
      </select>
    </div>
    <div class="surface">
      <small>События с известными днём и месяцем · {events.length}</small>
      {#snippet item(e: (typeof events)[number])}
        <button
          class={[
            "event",
            { death: e.k === "Смерть", marriage: e.k === "Брак" },
          ]}
          title={e.name + " · " + e.k + " " + (e.year || "")}
          onclick={() => open(e.p)}
        >
          {#if list}<b>
              {String(e.day).padStart(2, "0")}.{String(e.month).padStart(
                2,
                "0",
              )}
            </b>{/if}
          {#if e.k === "Смерть"}<Flower2 />{:else if e.k === "Брак"}<Heart
            />{:else}<Cake />{/if}
          <span>{e.name}</span>{#if list}<small>
              {e.k}
              {e.year || ""}
            </small>{/if}
        </button>
      {/snippet}
      {#if list}
        {#each events as e, i}
          {#if !i || events[i - 1].month !== e.month}<h3>
              {months[e.month]}
            </h3>{/if}
          {@render item(e)}
        {:else}<p>Событий за этот период нет.</p>{/each}
      {:else}
        <div class="scroll">
          <div class="grid">
            {#each ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as title}<b>
                {title}
              </b>{/each}
            {#each Array(days) as _, i}
              <div
                class="day"
                style:grid-column={i === 0 ? first + 1 : undefined}
              >
                <b
                  class={{
                    today:
                      i + 1 === today.getDate() &&
                      month === today.getMonth() + 1 &&
                      year === today.getFullYear(),
                  }}
                >
                  {i + 1}
                </b>
                {#each events.filter((e) => e.day === i + 1) as e}{@render item(
                    e,
                  )}{/each}
              </div>
            {/each}
          </div>
        </div>
        {#if month === 2 && days === 28 && events.some((e) => e.day === 29)}<h3>
            29 февраля · високосные годы
          </h3>
          {#each events.filter((e) => e.day === 29) as e}{@render item(
              e,
            )}{/each}{/if}
      {/if}
    </div>
  {:else}<FamilyMap {tree} {open} {persist} />{/if}
</main>

<style>
  .filters {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin: 18px 0;
  }
  .filters select {
    width: auto;
  }
  .scroll {
    overflow: auto;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    min-width: 655px;
    gap: 8px;
    margin-top: 12px;
  }
  .grid > b {
    text-align: center;
    color: var(--accent);
  }
  .day {
    min-height: max(94px, calc((100dvh - 350px) / 5));
    border-radius: 14px;
    border: 1px solid var(--stroke);
    padding: 7px;
    min-width: 0;
  }
  .day:has(.today) {
    background: var(--tint);
  }
  .day > b {
    display: grid;
    place-items: center;
    width: 27px;
    height: 27px;
    margin-bottom: 5px;
    border-radius: 50%;
  }
  .today {
    background: var(--green);
    color: white;
  }
  .event {
    width: 100%;
    justify-content: start;
    padding: 12px;
    text-align: left;
    gap: 8px;
  }
  .event span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }
  .day .event {
    font-size: 12px;
    padding: 5px 7px;
    background: color-mix(in srgb, var(--accent) 12%, var(--surface));
    margin-bottom: 4px;
    gap: 4px;
  }
  .day .death {
    background: color-mix(in srgb, #9a8dae 18%, var(--surface));
  }
  .day .marriage {
    background: color-mix(in srgb, #d59846 19%, var(--surface));
  }
  .day .event:hover {
    outline: 1px solid var(--accent);
  }
  .day :global(svg) {
    width: 14px;
    height: 14px;
  }
  .surface h3 {
    margin: 18px 0 6px;
  }
</style>
