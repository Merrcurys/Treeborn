<script lang="ts">
  import { writable } from "./server";
  import { localDate, dateInput } from "./dates";
  import { onMount, untrack } from "svelte";
  import L from "leaflet";
  import "leaflet/dist/leaflet.css";
  import { MapPin, Plus, LocateFixed } from "@lucide/svelte";
  import {
    full,
    labels,
    type Kind,
    type Tree,
    type Site,
    type Person,
    type Point,
  } from "./tree";
  import { entries, towns, approximate, saveSite, type Entry } from "./places";
  let {
    tree,
    open,
    persist,
  }: { tree: Tree; open: (p: Person) => void; persist: () => void } = $props();
  let host: HTMLDivElement;
  let map = $state.raw<L.Map>();
  const years = [
    1650, 1700, 1715, 1783, 1800, 1815, 1871, 1872, 1873, 1878, 1879, 1880,
    1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010, 2012,
  ];
  const currentYear = new Date().getFullYear();
  const mapYears = [...years, currentYear];
  function nearest(date: string) {
    const target = Number(date.match(/\b\d{4}\b/)?.[0]);
    if (!target) return;
    return mapYears.reduce((best, y) =>
      Math.abs(y - target) < Math.abs(best - target) ? y : best,
    );
  }
  let byPeriod = $state(false);
  let year = $state(2010),
    online = $state(true),
    error = $state(""),
    query = $state(""),
    filter = $state("");
  const period = $derived(byPeriod ? (online ? currentYear : year) : null);
  let group = $state(""),
    active = $state.raw<Entry>(),
    draft = $state<Site>(),
    personId = $state("");
  const kinds = Object.keys(labels) as Kind[];
  let people = $derived(
    [...tree.people].sort((a, b) => full(a).localeCompare(full(b), "ru")),
  );
  let rows = $derived(entries(tree));
  let visible = $derived(
    rows.filter(
      (r) =>
        (!period || nearest(r.site.date) === period) &&
        (!filter || r.site.kind === filter) &&
        [r.name, r.site.place, localDate(r.site.date, r.site.dateText)]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    ),
  );
  let list = $derived(
    group ? visible.filter((r) => String(r.point) === group) : visible,
  );
  let person = $derived(tree.people.find((p) => p.id === personId));
  function fit() {
    const pts = visible.flatMap((r) => (r.point ? [r.point] : []));
    if (pts.length)
      map?.fitBounds(pts, { padding: [40, 40], maxZoom: 8, animate: false });
    else map?.setView([55, 40], 4);
  }
  function focus(point?: Point) {
    if (point && map)
      map.setView(point, Math.max(map.getZoom(), online ? 13 : 7));
  }
  onMount(() => {
    const m = L.map(host, {
      minZoom: 2,
      maxZoom: 19,
      preferCanvas: true,
      worldCopyJump: true,
    });
    const labelsPane = m.createPane("townLabels");
    labelsPane.style.zIndex = "450";
    labelsPane.style.pointerEvents = "none";
    map = m;
    fit();
    m.on("click", (e) => {
      if (draft) {
        const { lat, lng } = e.latlng.wrap();
        draft.point = [+lat.toFixed(6), +lng.toFixed(6)];
      } else group = "";
    });
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(host);
    return () => {
      resize.disconnect();
      m.remove();
    };
  });
  $effect(() => {
    const m = map;
    if (!m) return;
    error = "";
    if (online) {
      const tiles = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
          maxZoom: 19,
        },
      );
      tiles.on(
        "tileerror",
        () =>
          (error =
            "Часть карты не загрузилась. Проверьте интернет или выберите офлайн-слой."),
      );
      tiles.addTo(m);
      return () => {
        tiles.remove();
      };
    }
    const layer = L.layerGroup().addTo(m);
    const controller = new AbortController();
    const era = year;
    Promise.all(
      [era, "water"].map(async (file) => {
        const response = await fetch("/maps/" + file + ".geojson", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      }),
    )
      .then(([data, water]) => {
        if (controller.signal.aborted) return;
        L.geoJSON(data, {
          interactive: true,
          bubblingMouseEvents: true,
          style: (f) => ({
            color: "#968363",
            weight: 1,
            fillOpacity: 1,
            fillColor: ["#efe6c9", "#e2dfbe", "#efdbba", "#e3e7cd"][
              (f?.properties.NAME?.length ?? 0) % 4
            ],
          }),
          onEachFeature: (f, l) => {
            const text = document.createElement("span");
            text.textContent = f.properties.NAME;
            l.bindTooltip(text, { sticky: true });
          },
        }).addTo(layer);
        L.geoJSON(water, {
          interactive: false,
          style: {
            color: "#86b4c3",
            weight: 1.5,
            fillColor: "#b5d9e1",
            fillOpacity: 1,
          },
        }).addTo(layer);
      })
      .catch(() => {
        if (!controller.signal.aborted) error = "Не удалось прочитать карту";
      });
    const names = L.layerGroup().addTo(m);
    function redraw() {
      names.clearLayers();
      const seen: L.Point[] = [];
      for (const [name, lat, lng] of towns) {
        if (!m!.getBounds().contains([lat, lng])) continue;
        const p = m!.latLngToContainerPoint([lat, lng]);
        if (
          seen.some(
            (q) => Math.abs(p.x - q.x) < 110 && Math.abs(p.y - q.y) < 25,
          )
        )
          continue;
        seen.push(p);
        const label = document.createElement("span");
        label.textContent = name;
        L.tooltip({
          permanent: true,
          direction: "center",
          className: "town",
          pane: "townLabels",
          offset: [0, 22],
        })
          .setLatLng([lat, lng])
          .setContent(label)
          .addTo(names);
      }
    }
    redraw();
    m.on("moveend", redraw);
    return () => {
      controller.abort();
      layer.remove();
      names.remove();
      m.off("moveend", redraw);
    };
  });
  $effect(() => {
    const m = map;
    if (!m) return;
    const markers = L.layerGroup().addTo(m);
    const groups = new Map<string, Entry[]>();
    for (const row of visible)
      if (row.point) {
        const key = String(row.point);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      }
    const editing = !!draft;
    for (const [key, items] of groups) {
      const r = items[0];
      const title = r.site.place + " · " + items.length;
      const icon = L.divIcon({
        className: "family-pin" + (group === key ? " chosen" : ""),
        html: String(items.length),
        iconSize: [30, 30],
      });
      const pin = L.marker(r.point!, {
        icon,
        title,
        alt: title,
        interactive: !editing,
        keyboard: !editing,
      }).addTo(markers);
      pin.on("click", () => {
        group = key;
        active = undefined;
      });
    }
    if (draft?.point)
      L.marker(draft.point, {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        icon: L.divIcon({ className: "draft-pin", iconSize: [22, 22] }),
      }).addTo(markers);
    return () => {
      markers.remove();
    };
  });
  $effect(() => {
    filter;
    query;
    period;
    if (untrack(() => !!draft)) return;
    group = "";
    active = undefined;
    untrack(fit);
  });
  function begin(row?: Entry) {
    active = row;
    personId = row?.person.id ?? people[0].id;
    draft = row ? { ...row.site } : { kind: "RESI", date: "", place: "" };
    draft.date = localDate(draft.date, draft.dateText);
    focus(row?.point);
  }
  function defaults() {
    if (!draft || !person || active) return;
    const kind = draft.kind;
    const existing = rows.find(
      (r) => r.person === person && r.site.kind === kind,
    );
    if ((kind === "BIRT" || kind === "DEAT") && existing)
      draft = { ...existing.site };
    else
      draft = {
        kind,
        place: "",
        dateText:
          kind === "BIRT"
            ? person.birthText
            : kind === "DEAT"
              ? person.deathText
              : undefined,
        date:
          kind === "BIRT"
            ? person.born
            : kind === "DEAT" && person.died !== "Y"
              ? person.died
              : "",
      };
    draft.date = localDate(draft.date, draft.dateText);
  }
  function removePlace() {
    if (
      !active ||
      !person ||
      !confirm(
        "Удалить место? Для рождения и смерти дата сохранится. Остальные события удаляются вместе с местом.",
      )
    )
      return;
    const source = active.original;
    if (source) {
      const owner = [person, ...tree.families].find((o) =>
        o.sites?.includes(source),
      );
      if (owner) owner.sites = owner.sites?.filter((s) => s !== source);
    } else if (active.site.kind === "BIRT") {
      person.place = "";
      delete person.birthPoint;
    } else {
      delete person.deathPlace;
      delete person.deathPoint;
    }
    draft = active = undefined;
    group = "";
    persist();
  }
  function save() {
    if (!person || !draft?.place.trim()) return;
    const point = draft.point ?? approximate(draft.place);
    const originalDate =
      active?.site.date ??
      (draft.kind === "BIRT"
        ? person.born
        : draft.kind === "DEAT" && person.died !== "Y"
          ? person.died
          : "");
    const date = dateInput(draft.date, originalDate, draft.dateText);
    saveSite(
      person,
      { ...draft, ...date, place: draft.place.trim() },
      active?.original,
    );
    persist();
    draft = undefined;
    active = undefined;
    query = filter = group = "";
    if (period && nearest(date.date) !== period) byPeriod = false;
    focus(point);
  }
</script>

<div class="row wrap">
  <h2><MapPin /> Карта семьи</h2>
  <div class="layers">
    <select
      aria-label="Исторические границы"
      value={online ? "" : year}
      onchange={(e) => {
        year = Number(e.currentTarget.value);
        online = false;
      }}
    >
      <option disabled value="">Исторические границы</option>
      {#each years as y}
        <option value={y}>Границы · {y} г.</option>
      {/each}
    </select>
    <button aria-pressed={online} onclick={() => (online = true)}>
      Современная карта · {currentYear}
    </button>
    <select
      aria-label="Период событий"
      bind:value={byPeriod}
      disabled={!!draft}
    >
      <option value={false}>Все события</option>
      <option value={true}>Только события этой эпохи</option>
    </select>
  </div>
  {#if writable()}<button
    class="primary"
    disabled={!people.length || !!draft}
    onclick={() => begin()}
  >
    <Plus /> Добавить место
  </button>{/if}
</div>
<div class="mapgrid">
  <div class="atlas">
    <div class="canvas" data-editing={!!draft} bind:this={host}></div>
    <div class="map-note">
      <button title="Показать все точки" onclick={fit}><LocateFixed /></button>
      {#if online}OpenStreetMap · Сервис получает область просмотра. Имена и
        записи остаются на устройстве.
      {:else}Границы на {year} г. · A. Ourednik, Historical Basemaps · Города и водоёмы
        современные.
      {/if}
      {#if period}События с известным годом отнесены к ближайшей карте.{:else if !online}Для
        улиц включите онлайн-карту.{/if}
    </div>
    {#if error}<p role="alert">{error}</p>{/if}
  </div>
  <div class="surface panel">
    {#if draft}
      <h3>{active ? "Изменить место" : "Новое место"}</h3>
      {#if active}<b>{active.name} · {labels[draft.kind]}</b>
      {:else}
        <label>
          Человек<select
            bind:value={personId}
            onchange={() => queueMicrotask(defaults)}
          >
            {#each people as p}<option value={p.id}>
                {full(p)}
                {localDate(p.born, p.birthText)}
              </option>{/each}
          </select>
        </label>
        <label>
          Событие<select
            bind:value={draft.kind}
            onchange={() => queueMicrotask(defaults)}
          >
            {#each kinds.filter((k) => !["MARR", "DIV"].includes(k)) as k}<option
                value={k}
              >
                {labels[k]}
              </option>{/each}
          </select>
        </label>
        {#if (draft.kind === "BIRT" && person?.place) || (draft.kind === "DEAT" && person?.deathPlace)}<small>
            Изменится существующее место события.
          </small>{/if}
      {/if}
      <label>
        Место<input
          placeholder="Город, адрес или кладбище"
          bind:value={draft.place}
        />
      </label>
      <label>
        Дата<input placeholder="1900 или 05.03.1900" bind:value={draft.date} />
      </label>
      <button
        class="border"
        disabled={!approximate(draft.place)}
        onclick={() => focus(approximate(draft?.place || ""))}
      >
        Показать центр города
      </button>
      <p>Нажмите на карту, чтобы поставить или переместить точку.</p>
      {#if draft.point}<small>
          {draft.point.join(", ")}
          <button
            onclick={() => {
              if (draft) draft.point = undefined;
            }}
          >
            Убрать точку
          </button>
        </small>{/if}
      <div class="row">
        <button onclick={() => (draft = undefined)}>Отмена</button><button
          class="primary"
          disabled={!draft.place.trim()}
          onclick={save}
        >
          Сохранить
        </button>
      </div>
      {#if active}<button onclick={removePlace}>Удалить место</button>{/if}
    {:else}
      <input placeholder="Найти место, человека или год" bind:value={query} />
      <select aria-label="Тип события" bind:value={filter}>
        <option value="">Все события</option>{#each kinds as k}<option
            value={k}
          >
            {labels[k]}
          </option>{/each}
      </select>
      <div class="row">
        <b>События · {list.length}</b>{#if group}<button
            onclick={() => (group = "")}
          >
            Все места
          </button>{:else}<small>
            На карте · {list.filter((r) => r.point).length}
          </small>{/if}
      </div>
      <div class="results">
        {#key group}
          {#each list as r}
            <div class={["item", { selected: active === r }]}>
              <button
                class="place"
                onclick={() => {
                  active = r;
                  if (r.point) focus(r.point);
                  else if (writable()) begin(r);
                }}
              >
                <small>
                  {labels[r.site.kind]}
                  {localDate(r.site.date, r.site.dateText)} · {r.site.point
                    ? "Точка"
                    : r.point
                      ? "≈ Центр города"
                      : "Без точки"}
                </small>
                <strong>{r.site.place}</strong><span>{r.name}</span>
              </button>
              <div class="row">
                <button onclick={() => open(r.person)}>Карточка</button>{#if writable()}<button
                  onclick={() => begin(r)}
                >
                  {r.site.point ? "Изменить" : "Уточнить место"}
                </button>{/if}
              </div>
            </div>
          {:else}<p>Мест не найдено</p>{/each}
        {/key}
      </div>
    {/if}
  </div>
</div>

<style>
  .layers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .layers select,
  .layers button {
    width: auto;
    font-size: 14px;
    min-height: 42px;
    border-radius: 12px;
  }
  .layers button[aria-pressed="true"],
  .layers:has(button[aria-pressed="false"]) select {
    background-color: var(--tint);
    color: var(--accent);
    font-weight: 700;
  }

  .mapgrid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(315px, 30%);
    gap: 16px;
    margin-top: 18px;
    height: max(550px, calc(100dvh - 200px));
  }
  .atlas,
  .panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .canvas {
    min-height: 320px;
    isolation: isolate;
    flex: 1;
    background: #c6dee1;
    border-radius: 16px;
    border: 1px solid var(--stroke);
  }
  .canvas[data-editing="true"] {
    cursor: crosshair;
  }
  .map-note {
    display: flex;
    align-items: center;
    font-size: 12px;
    gap: 6px;
  }
  .panel {
    gap: 12px;
    overflow: auto;
  }
  .panel label {
    display: grid;
    gap: 5px;
  }
  .results {
    overflow: auto;
    flex: 1;
    min-height: 160px;
  }
  .item {
    border-top: 1px solid var(--stroke);
    padding: 6px 0;
  }
  .selected {
    background: var(--tint);
  }
  .place {
    display: grid;
    justify-content: stretch;
    text-align: left;
    width: 100%;
    gap: 5px;
    font-weight: 400;
  }
  .item .row button {
    color: var(--accent);
    font-size: 12px;
    padding-block: 5px;
  }
  .canvas :global(.family-pin),
  .canvas :global(.draft-pin) {
    display: grid;
    place-items: center;
    background: #256551;
    color: white;
    border: 2px solid white;
    box-shadow: 0 2px 6px #25352b60;
    border-radius: 50%;
    font: bold 14px sans-serif;
  }
  .canvas :global(.chosen),
  .canvas :global(.draft-pin) {
    background: #be522c;
  }
  .canvas :global(.town) {
    background: none;
    border: none;
    box-shadow: none;
    color: #53442f;
    text-shadow:
      0 0 3px white,
      0 0 4px white;
  }
  @media (max-width: 850px) {
    .mapgrid {
      grid-template-columns: 1fr;
      height: auto;
    }
    .canvas {
      min-height: 44dvh;
    }
    .panel {
      max-height: 600px;
    }
  }
</style>
