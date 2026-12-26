<script lang="ts">
  import { full, type Person, type Tree } from "./tree";
  import { connections, eventDate } from "./events";
  import { Cake, Flower2, MapPin, CalendarDays } from "@lucide/svelte";
  let {
    tree,
    root,
    mode,
    open,
  }: { tree: Tree; root: string; mode: string; open: (p: Person) => void } =
    $props();
  let blood = $state(false),
    month = $state(0),
    kind = $state(""),
    query = $state("");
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
  let places = $derived(
    tree.people
      .filter(
        (p) =>
          p.place &&
          [p.place, full(p)]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .sort((a, b) => a.place.localeCompare(b.place, "ru")),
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
    <h2><MapPin /> Карта семьи</h2>
    <div class="mapgrid">
      <div class="surface">
        <img src="/atlas.svg" alt="Карта мира" /><small>
          Natural Earth · Карта работает без интернета
        </small>
        <p>Здесь появятся отметки мест рождения, учёбы и захоронений.</p>
      </div>
      <div class="surface">
        <h3>Места рождения · {places.length}</h3>
        <input
          placeholder="Найти место или человека"
          bind:value={query}
        />{#each places as p}<button class="place" onclick={() => open(p)}>
            {p.place}<small>{full(p)}</small>
          </button>{:else}<p>Мест не найдено</p>{/each}
      </div>
    </div>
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
  .event,
  .place {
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
  .place {
    display: grid;
    gap: 5px;
  }
  .mapgrid {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 18px;
    margin-top: 24px;
    align-items: start;
  }
  .mapgrid img {
    width: 100%;
  }
  .mapgrid .surface {
    max-height: calc(100dvh - 220px);
    overflow: auto;
  }
  @media (max-width: 750px) {
    .mapgrid {
      grid-template-columns: 1fr;
    }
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
