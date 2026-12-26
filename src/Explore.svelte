<script lang="ts">
  import FamilyMap from "./FamilyMap.svelte";
  import { full, type Person, type Tree } from "./tree";
  import { connections, eventDate } from "./events";
  import { Cake, Flower2, CalendarDays } from "@lucide/svelte";
  let {
    tree,
    root,
    mode,
    persist,
    open,
  }: {
    persist: () => void;
    tree: Tree;
    root: string;
    mode: string;
    open: (p: Person) => void;
  } = $props();
  let blood = $state(false),
    month = $state(0),
    kind = $state("");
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
  let relatives = $derived(connections(tree, root).blood);
  let events = $derived(
    tree.people
      .filter((p) => !blood || relatives.has(p.id))
      .flatMap((p) =>
        ["born", "died"].flatMap((k) => {
          const date = eventDate(k === "born" ? p.born : p.died);
          return date &&
            (!month || date.month === month) &&
            (!kind || kind === k)
            ? [{ ...date, p, k }]
            : [];
        }),
      )
      .sort((a, b) => a.key - b.key || a.year - b.year),
  );
</script>

<main class="workspace">
  {#if mode === "Календарь"}
    <div class="row wrap">
      <h2><CalendarDays /> Семейный календарь</h2>
      <div class="seg">
        {#each ["Все", "Кровные родственники"] as label, i}<button
            aria-pressed={blood === !!i}
            onclick={() => (blood = !!i)}
          >
            {label}
          </button>{/each}
      </div>
    </div>
    <div class="row wrap filters">
      <select aria-label="Месяц" bind:value={month}>
        {#each months as m, i}<option value={i}>{m}</option>{/each}
      </select><select aria-label="Событие" bind:value={kind}>
        <option value="">Все события</option><option value="born">
          Дни рождения
        </option><option value="died">Даты смерти</option>
      </select><small>
        Показаны даты с известными днём и месяцем · {events.length}
      </small>
    </div>
    <div class="surface">
      {#each events as e, i}
        {#if !i || events[i - 1].month !== e.month}<h3>
            {months[e.month]}
          </h3>{/if}
        <button class="event" onclick={() => open(e.p)}>
          <b>
            {String(e.day).padStart(2, "0")}.{String(e.month).padStart(2, "0")}
          </b>{#if e.k === "born"}<Cake color="#459779" />{:else}<Flower2
              color="#9d819e"
            />{/if}<span>{full(e.p)}</span><small>
            {e.k === "born" ? "День рождения" : "Дата смерти"}
            {e.year || ""}
          </small>
        </button>
      {:else}<p>Нет точных дат для выбранного периода.</p>{/each}
    </div>
  {:else}
    <FamilyMap {tree} {open} {persist} />
  {/if}
</main>

<style>
  .filters {
    justify-content: flex-start;
    margin: 22px 0;
  }
  .filters select {
    width: auto;
  }
  .event {
    width: 100%;
    border-top: 1px solid var(--stroke);
    border-radius: 0;
    text-align: left;
    justify-content: start;
    padding: 15px;
    gap: 18px;
  }
  .event span {
    flex: 1;
  }
  @media (max-width: 750px) {
    .event {
      gap: 6px;
      padding: 10px 0;
      font-size: 12px;
    }
    .event small {
      width: 90px;
    }
  }
</style>
