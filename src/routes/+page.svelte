<script lang="ts">
  import { isTauri } from "@tauri-apps/api/core";
  import Explore from "../Explore.svelte";
  import Stats from "../Stats.svelte";
  import {
    Square,
    Copy,
    Moon,
    Sun,
    Map as MapIcon,
    CalendarDays,
    Paperclip,
  } from "@lucide/svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  const appWindow = isTauri() ? getCurrentWindow() : null;
  let custom = $state(false),
    maximized = $state(false);
  onMount(() => {
    if (!appWindow) return;
    const win = appWindow;
    const update = () =>
      win
        .isMaximized()
        .then((v) => (maximized = v))
        .catch(fail);
    win
      .isDecorated()
      .then((v) => {
        custom = !v;
        update();
      })
      .catch(fail);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  });
  let page = $state("Дерево"),
    dark = $state(localStorage.getItem("theme") === "dark");
  $effect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  });
  function navigate(label: string) {
    close();
    if (["Дерево", "Статистика", "Карта", "Календарь"].includes(label)) {
      if (label === "Дерево" && page === label) center();
      page = label;
    } else show(label);
  }

  import Backdrop from "../Backdrop.svelte";
  import { defaults, lineages, filterTree, life, displayName } from "../view";
  let view = $state({
    ...defaults,
    ...JSON.parse(localStorage.getItem("treeborn-view") || "{}"),
  }) as typeof defaults;
  $effect(() => localStorage.setItem("treeborn-view", JSON.stringify(view)));
  const switches = [
    ["patronymic", "Показать отчество"],
    ["maiden", "Показывать девичью фамилию"],
    ["ribbon", "Ленточка для тех, кто уже не с нами"],
    ["relations", "Показывать степень родства"],
    ["horizontal", "Горизонтальный вид карточки"],
  ] as const;
  let sx = $derived(view.horizontal ? 1.52 : 1),
    sy = $derived(view.horizontal ? 0.72 : 1);

  import { preventDefault } from "svelte/legacy";

  import { kinship } from "../kinship";
  import { onMount } from "svelte";
  import { get, set } from "idb-keyval";
  import {
    Network,
    UsersRound,
    Images,
    Files,
    ChartNoAxesColumn,
    Search,
    Plus,
    Minus,
    Maximize,
    SlidersHorizontal,
    Heart,
    ChevronDown,
    X,
    Download,
    Upload,
    CloudCheck,
    Pencil,
    Trash2,
    FileText,
    FolderPlus,
    LocateFixed,
    ArrowDownToLine,
    Focus,
  } from "@lucide/svelte";
  import {
    blank,
    demo,
    layout,
    full,
    years,
    photo,
    type Person,
    type Tree,
  } from "../tree";
  import { archive, ged, download, read } from "../io";
  import "@fontsource-variable/manrope";
  import "@fontsource/lora/500.css";
  import "../style.css";
  let tree: Tree = $state({ people: [], families: [], title: "" }),
    pending: Tree = $state({ people: [], families: [], title: "" });
  let panel = $state(""),
    menu = $state(""),
    query = $state(""),
    title = $state(""),
    status = $state("Загрузка…"),
    problem = $state(""),
    ready = $state(false);
  let selected = $state("I9"),
    draft = $state(blank()),
    relation = $state(""),
    partner = $state(""),
    editing = $state(false),
    preview: File = $state(undefined!);
  let width = $state(1200),
    height = $state(700),
    z = $state(1),
    x = $state(0),
    y = $state(0);
  let picker: HTMLInputElement = $state(undefined!);
  let drag: { x: number; y: number } | null = $state(null);
  const nav = [
    ["Дерево", Network],
    ["Люди", UsersRound],
    ["Фотографии", Images],
    ["Документы", Files],
    ["Карта", MapIcon],
    ["Календарь", CalendarDays],
    ["Статистика", ChartNoAxesColumn],
  ] as const;
  const urls = new Map<File, string>();
  function url(f: File) {
    if (!urls.has(f)) urls.set(f, URL.createObjectURL(f));
    return urls.get(f)!;
  }
  function release() {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls.clear();
  }
  let hover = $state("");
  let root = $derived(
    tree.people.find((p) => p.id === tree.root) ?? tree.people[0],
  );
  let labels = $derived(kinship(tree, root?.id || ""));
  function anchor(id: string) {
    tree.root = id;
    selected = id;
    center();
    close();
    persist();
  }
  let groups = $derived(lineages(tree, root?.id || ""));
  let visible = $derived(
    view.scope === "all"
      ? tree
      : filterTree(
          tree,
          view.scope === "direct" ? groups.direct : groups.children,
        ),
  );
  let graph = $derived(layout(visible, view.reverse));
  let colors = $derived.by(() => {
    const result = new Map<string, string>();
    if (view.lineColor === "mono") return result;
    for (const p of tree.people) {
      if (view.lineColor === "sex") {
        if (p.sex === "M") result.set(p.id, dark ? "#74bff9" : "#479bda");
        if (p.sex === "F") result.set(p.id, dark ? "#ff98be" : "#dc719f");
      } else if (p.last.trim()) {
        let hash = 0;
        for (const c of p.last.trim().toLowerCase())
          hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
        result.set(
          p.id,
          "hsl(" + ((hash * 137.508) % 360) + " 59% " + (dark ? 69 : 43) + "%)",
        );
      }
    }
    return result;
  });

  let current = $derived(tree.people.find((p) => p.id === selected));
  let media = $derived(
    tree.people.flatMap((p) => p.files.map((file) => ({ p, file }))),
  );
  let matches = $derived(
    tree.people.filter((p) =>
      full(p).toLowerCase().includes(query.toLowerCase()),
    ),
  );
  let fit = $derived(
    Math.max(
      0.001,
      Math.min(
        1.15,
        (width - 48) / (graph.width * sx),
        (height - 28) / (graph.height * sy),
      ),
    ),
  );
  let scale = $derived(z * fit);
  let relatives = $derived(
    tree.families.filter((f) =>
      [...f.parents, ...f.children].includes(selected),
    ),
  );
  let couples = $derived(relatives.filter((f) => f.parents.includes(selected)));
  let parents = $derived(relatives.find((f) => f.children.includes(selected)));
  function countLabel(n: number, one: string, few: string, many: string) {
    const form = new Intl.PluralRules("ru").select(n);
    return n + " " + (form === "one" ? one : form === "few" ? few : many);
  }
  function fail(e: unknown) {
    problem = String(e);
  }
  onMount(() => {
    async function load() {
      try {
        tree = (await get<Tree>("treeborn")) ?? (await demo());
        tree.root ??=
          tree.people.find((p) => p.id === "I9")?.id ?? tree.people[0]?.id;
        selected = root?.id || "";
        ready = true;
        status = "Локальное хранение";
      } catch (e) {
        fail(e);
      }
    }
    load();
    function sync(e: StorageEvent) {
      if (e.key === "theme") dark = e.newValue === "dark";
    }
    window.addEventListener("storage", sync);
    return () => {
      release();
      window.removeEventListener("storage", sync);
    };
  });
  async function persist() {
    status = "Сохранение…";
    try {
      await set("treeborn", $state.snapshot(tree));
      status = "Сохранено локально";
    } catch (e) {
      status = "Не сохранено";
      fail(e);
    }
  }
  function close() {
    panel = menu = "";
    query = "";
  }
  function show(s: string) {
    close();
    panel = s;
  }
  function center() {
    z = 1;
    x = y = 0;
  }
  function zoom(n: number, dx = 0, dy = 0) {
    const prev = z;
    z = Math.min(Math.max(4, 2 / fit), Math.max(0.15, n));
    x = dx + ((x - dx) * z) / prev;
    y = dy + ((y - dy) * z) / prev;
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    zoom(
      z * Math.exp(-e.deltaY * 0.0015),
      e.clientX - rect.left - width / 2,
      e.clientY - rect.top - height / 2,
    );
  }
  function focus(id: string) {
    page = "Дерево";
    close();
    selected = id;
    if (!visible.people.some((p) => p.id === id)) view.scope = "all";
    const n = graph.nodes.find((n) => n.p.id === id);
    if (n) {
      z = 1 / fit;
      x = -n.x * sx;
      y = -n.y * sy;
    }
  }
  function open(p: Person) {
    selected = p.id;
    show("Карточка");
  }
  function edit(p?: Person, rel = "") {
    editing = !!p;
    draft = p ? { ...p, files: [...p.files] } : blank();
    relation = rel;
    partner =
      couples.length === 1
        ? couples[0].parents.find((id) => id !== selected) || ""
        : "";
    show(p ? "Редактировать" : "Добавить человека");
  }
  function savePerson() {
    draft.name = draft.name.trim();
    draft.last = draft.last.trim();
    if (!full(draft).trim()) {
      problem = "Введите имя или фамилию";
      return;
    }
    if (editing && current?.place !== draft.place) delete draft.birthPoint;
    if (editing)
      tree.people = tree.people.map((p) => (p.id === draft.id ? draft : p));
    else {
      tree.people = [...tree.people, draft];
      if (current) {
        if (relation === "Супруги")
          tree.families.push({ parents: [selected, draft.id], children: [] });
        if (relation === "Родитель") {
          if (parents) {
            if (parents.children.length > 1) {
              parents.children = parents.children.filter(
                (id) => id !== selected,
              );
              tree.families.push({
                parents: [...parents.parents, draft.id],
                children: [selected],
              });
            } else parents.parents.push(draft.id);
          } else
            tree.families.push({ parents: [draft.id], children: [selected] });
        }
        if (relation === "Ребёнок") {
          const family = couples.find((f) =>
            partner ? f.parents.includes(partner) : f.parents.length === 1,
          );
          if (family) family.children.push(draft.id);
          else
            tree.families.push({ parents: [selected], children: [draft.id] });
        }
      }
    }
    selected = draft.id;
    tree = { ...tree };
    close();
    center();
    persist();
  }
  function remove() {
    tree.people = tree.people.filter((p) => p.id !== selected);
    tree.families = tree.families
      .map((f) => ({
        ...f,
        parents: f.parents.filter((id) => id !== selected),
        children: f.children.filter((id) => id !== selected),
      }))
      .filter(
        (f) => f.parents.length > 1 || (f.parents.length && f.children.length),
      );
    if (tree.root === selected) tree.root = tree.people[0]?.id;
    selected = root?.id || "";
    close();
    center();
    persist();
  }
  async function loadFile(f: File) {
    try {
      pending = await read(f);
      show("Заменить дерево?");
    } catch (e) {
      fail(e);
    }
  }
  async function output(zip: boolean) {
    close();
    try {
      const data = zip ? new Uint8Array(await archive(tree)) : ged(tree);
      await download(
        new File(
          [data],
          tree.title.replace(/[\\/:*?"<>|]/g, "_") + (zip ? ".zip" : ".ged"),
        ),
      );
    } catch (e) {
      fail(e);
    }
  }
  function attach(list: FileList | null) {
    if (list) draft.files = [...draft.files, ...Array.from(list)];
  }
  function rename() {
    title = tree.title;
    show("Название дерева");
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape") {
      if (preview) preview = undefined!;
      else close();
    }
  }}
  onpointerup={() => (drag = null)}
  onpointermove={(e) => {
    if (drag) {
      x = e.clientX - drag.x;
      y = e.clientY - drag.y;
    }
  }}
/>
{#snippet avatar(p: Person)}
  {#if p.files.find(photo)}<img
      class="avatar"
      src={url(p.files.find(photo)!)}
      alt=""
    />{:else}<span class="avatar">{p.name[0]}{p.last[0] || ""}</span>{/if}
{/snippet}
<header data-tauri-drag-region class={{ custom }}>
  <div class="brand" data-tauri-drag-region>
    <img src="/tree.svg" alt="" />Treeborn
  </div>
  <nav>
    {#each nav as [label, Icon]}<button
        class={{ active: label === page }}
        title={label}
        onclick={() => navigate(label)}
      >
        <Icon /><span>{label}</span>
      </button>{/each}
  </nav>
  <div class="dragspace" data-tauri-drag-region></div>
  <div class="tools">
    <button
      title={dark ? "Светлая тема" : "Тёмная тема"}
      onclick={() => (dark = !dark)}
    >
      {#if dark}<Sun />{:else}<Moon />{/if}
    </button>
    <button title="Поиск" onclick={() => show("Поиск")}><Search /></button>
    <button
      class="border"
      title="Импорт и экспорт"
      onclick={() => (menu = menu === "file" ? "" : "file")}
    >
      <ArrowDownToLine /><span>Импорт и экспорт</span><ChevronDown size={15} />
    </button>
  </div>
  {#if custom && appWindow}
    <div class="caption">
      <button title="Свернуть" onclick={() => appWindow.minimize().catch(fail)}>
        <Minus />
      </button>
      <button
        title={maximized ? "Восстановить" : "Развернуть"}
        onclick={() => appWindow.toggleMaximize().catch(fail)}
      >
        {#if maximized}<Copy />{:else}<Square />{/if}
      </button>
      <button
        class="quit"
        title="Закрыть окно"
        onclick={() => appWindow.close().catch(fail)}
      >
        <X />
      </button>
    </div>
  {/if}
</header>
<input
  hidden
  bind:this={picker}
  type="file"
  accept=".ged,.gedcom,.zip"
  onchange={() => {
    const f = picker.files?.[0];
    if (f) loadFile(f);
    picker.value = "";
  }}
/>
{#if page === "Статистика"}<Stats
    {tree}
    root={root?.id || ""}
  />{:else if page !== "Дерево"}<Explore
    {tree}
    root={root?.id || ""}
    mode={page}
    {persist}
    {open}
  />{:else}
  <section class={{ dots: view.dots, horizontal: view.horizontal }}>
    <div class="bar">
      <div>
        <button
          class="heading"
          onclick={() => (menu = menu === "title" ? "" : "title")}
        >
          {tree.title || "Моё дерево"}<ChevronDown />
        </button>
        <small>
          <UsersRound />{countLabel(
            tree.people.length,
            "человек",
            "человека",
            "человек",
          )}<i></i><Network />{countLabel(
            graph.count,
            "поколение",
            "поколения",
            "поколений",
          )}
        </small>
      </div>
      <div class="tools">
        <button
          class="border"
          onclick={() => (menu = menu === "view" ? "" : "view")}
        >
          <SlidersHorizontal /><span>Вид дерева</span><ChevronDown size={15} />
        </button>
        <button class="primary" disabled={!ready} onclick={() => edit()}>
          <Plus />Добавить
        </button>
      </div>
    </div>
    <div
      class="canvas"
      role="application"
      bind:clientWidth={width}
      bind:clientHeight={height}
      {@attach (el) => {
        el.addEventListener("wheel", wheel, { passive: false });
        return () => el.removeEventListener("wheel", wheel);
      }}
      onpointerdown={(e) => {
        if (!(e.target as HTMLElement).closest("button"))
          drag = { x: e.clientX - x, y: e.clientY - y };
      }}
    >
      <div class="world" style:transform={"translate(" + x + "px," + y + "px)"}>
        <div class="plane" style:zoom={scale}>
          <div class="drawing" style:transform={"scale(" + sx + "," + sy + ")"}>
            {#if view.background}<Backdrop
                {graph}
                root={root?.id || ""}
                reverse={view.reverse}
              />{/if}
            <svg class="edges" width="1" height="1" overflow="visible">
              {#each graph.lines as line}
                <g
                  transform={"translate(" + line.dx + " 0)"}
                  class={{ highlight: !!hover && line.ids.includes(hover) }}
                >
                  <path class="halo" d={line.path} />
                  {#if view.lineColor === "mono"}<path d={line.path} />
                  {:else}
                    {#each line.segments as segment}
                      <path d={segment.d} stroke={colors.get(segment.id)} />
                      {#if segment.shared && colors.get(segment.shared) !== colors.get(segment.id)}
                        <path
                          d={segment.d}
                          stroke={colors.get(segment.shared)}
                          stroke-dasharray="9 12"
                        />
                      {/if}
                    {/each}
                  {/if}
                </g>
              {/each}
            </svg>
          </div>
          {#each graph.hearts as h}<div
              class="heart"
              style:left={h.x * sx + "px"}
              style:top={h.y * sy + "px"}
            >
              <Heart />
            </div>{/each}
          {#each graph.nodes as { x: nx, y: ny, p } (p.id)}
            <div
              class={["node", { selected: selected === p.id }]}
              style:left={nx * sx + "px"}
              style:top={ny * sy + "px"}
            >
              <button
                class={[
                  "person",
                  {
                    memorial: view.ribbon && !!p.died,
                    portrait: view.avatars && p.files.some(photo),
                  },
                ]}
                onclick={() => open(p)}
                onpointerenter={() => (hover = p.id)}
                onpointerleave={() => (hover = "")}
                title={[
                  view.relations ? labels.get(p.id) : "",
                  full(p),
                  years(p),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {#if view.avatars && p.files.some(photo)}{@render avatar(
                    p,
                  )}{/if}
                {#if view.relations && labels.has(p.id)}<em
                    class={{ long: (labels.get(p.id)?.length ?? 0) > 20 }}
                  >
                    {labels.get(p.id)}
                  </em>{/if}
                <strong class={{ tight: full(p).length > 27 }}>
                  {p.last}{#if view.maiden && p.maiden && p.maiden !== p.last}
                    ({p.maiden}){/if}{#if p.last && p.name}<br
                    />{/if}{displayName(p, view.patronymic)}
                </strong>
                {#if (view.dates === "all" || (view.dates === "dead" && p.died)) && (p.born || p.died)}<small>
                    {life(p)}
                  </small>{/if}
              </button>
              <button
                class="add"
                title="Добавить родственника"
                onclick={() => {
                  selected = p.id;
                  edit(undefined, "Ребёнок");
                }}
              >
                <Plus />
              </button>
            </div>
          {/each}
        </div>
      </div>
      {#if ready && !tree.people.length}<button
          class="primary empty"
          onclick={() => edit()}
        >
          <Plus />Добавить первого человека
        </button>{/if}
    </div>
    <footer>
      <small><CloudCheck />{status}</small>
      <div class="zoom">
        <button title="Уменьшить" onclick={() => zoom(z / 1.2)}>
          <Minus />
        </button><button onclick={() => zoom(1)}>
          {Math.round(z * 100)}%
        </button><button title="Увеличить" onclick={() => zoom(z * 1.2)}>
          <Plus />
        </button><b></b><button title="Вписать в окно" onclick={center}>
          <Maximize />
        </button><button
          title="К выбранному человеку"
          onclick={() => focus(selected)}
        >
          <LocateFixed />
        </button>
      </div>
    </footer>
  </section>{/if}
{#if menu}
  <button class="cover" aria-label="Закрыть" onclick={close}></button>
  <div class={"menu " + menu}>
    {#if menu === "view"}{#if root}<label>
          Считать родство от<select
            value={root.id}
            onchange={(e) => anchor(e.currentTarget.value)}
          >
            {#each tree.people as p}<option value={p.id}>
                {full(p)}
              </option>{/each}
          </select>
        </label>{/if}
      <label>
        Отображение<select bind:value={view.scope} onchange={center}>
          <option value="all">Все родственники</option><option value="direct">
            Только прямые родственники
          </option><option value="children">
            Прямые родственники и их дети
          </option>
        </select>
      </label>
      <h4>Визуальное оформление</h4>
      {#each switches as [key, title]}
        <label class="toggle">
          <input
            type="checkbox"
            bind:checked={view[key]}
            onchange={() => {
              if (key === "horizontal") center();
            }}
          />{title}
        </label>
      {/each}
      <label>
        Даты на дереве<select bind:value={view.dates}>
          <option value="all">Показывать все даты</option><option value="none">
            Не показывать
          </option><option value="dead">Показывать даты жизни ушедших</option>
        </select>
      </label>
      <label>
        Цвет линий<select bind:value={view.lineColor}>
          <option value="mono">Однотонные</option><option value="sex">
            По полу
          </option><option value="surname">По фамилии</option>
        </select>
      </label>
      {#if view.lineColor !== "mono"}<small class="legend">
          {view.lineColor === "sex"
            ? "Мужчины — голубой, женщины — розовый."
            : "У каждой фамилии свой цвет."} На общей линии чередуются цвета родителей.
        </small>{/if}
      {#each ["avatars", "background"] as key}
        <label>
          {key === "avatars" ? "Аватарки" : "Дерево на фоне"}<select
            bind:value={view[key as "avatars" | "background"]}
          >
            <option value={true}>Показать</option><option value={false}>
              Не показывать
            </option>
          </select>
        </label>
      {/each}
      <label class="toggle">
        <input
          type="checkbox"
          bind:checked={view.reverse}
          onchange={center}
        />Предки снизу
      </label>
      <label class="toggle">
        <input type="checkbox" bind:checked={view.dots} />Сетка фона
      </label>
    {:else if menu === "title"}
      <button onclick={rename}><Pencil />Переименовать</button><button
        onclick={() => {
          title = "";
          show("Новое дерево");
        }}
      >
        <FolderPlus />Новое дерево
      </button>
    {:else}
      <button
        onclick={() => {
          close();
          picker.click();
        }}
      >
        <Upload />Открыть GEDCOM или ZIP
      </button>
      <button onclick={() => output(false)}>
        <Download />GEDCOM без вложений
      </button>
      <button onclick={() => output(true)}>
        <Download />ZIP со всеми файлами
      </button>
    {/if}
  </div>
{/if}
{#if panel}
  <div class="overlay">
    <button class="cover" aria-label="Закрыть" onclick={close}></button>
    <article>
      <div class="row">
        <h2>{panel}</h2>
        <button title="Закрыть" onclick={close}><X /></button>
      </div>
      {#if panel === "Поиск" || panel === "Люди"}
        <input placeholder="Введите имя или фамилию" bind:value={query} />
        {#each matches as p}<div class="row">
            <button onclick={() => open(p)}>
              {@render avatar(p)}{full(p)}
            </button><button title="На дереве" onclick={() => focus(p.id)}>
              <Focus />
            </button>
          </div>{:else}<p>Никого не найдено</p>{/each}
      {:else if panel === "Карточка" && current}
        <div class="profile">
          {@render avatar(current)}
          <h2>{full(current)}</h2>
          {#if labels.has(current.id)}<em>{labels.get(current.id)}</em> ·
          {/if}
          {years(current)}{#if current.id !== root?.id}<div>
              <button onclick={() => anchor(selected)}>
                Считать родство от этого человека
              </button>
            </div>{/if}
        </div>
        <div class="actions">
          <button class="primary" onclick={() => edit(undefined, "Ребёнок")}>
            <Plus />Родственник
          </button><button class="border" onclick={() => edit(current)}>
            <Pencil />Изменить
          </button><button title="На дереве" onclick={() => focus(selected)}>
            <Focus />
          </button><button
            title="Удалить"
            onclick={() => show("Удалить человека?")}
          >
            <Trash2 />
          </button>
        </div>
        {#if current.born}<p>
            Рождение · {current.born}
            {current.place}
          </p>{:else if current.place}<p>{current.place}</p>{/if}
        {#if current.died}<p>
            {current.died === "Y" ? "Нет в живых" : "Смерть · " + current.died}
          </p>{/if}
        <p>{current.note}</p>
        <h3>Близкие родственники</h3>
        {#each tree.people.filter((p) => p.id !== selected && relatives.some( (f) => [...f.parents, ...f.children].includes(p.id) )) as p}
          <button onclick={() => open(p)}>
            {@render avatar(p)}{full(p)}
          </button>
        {:else}<small>Связей пока нет</small>{/each}
        <h3>Фотографии и документы</h3>
        {#each current.files as f}<button
            onclick={() => (photo(f) ? (preview = f) : download(f).catch(fail))}
          >
            {#if photo(f)}<img
                class="avatar"
                src={url(f)}
                alt=""
              />{:else}<Download />{/if}{f.name}
          </button>{/each}
        <button class="border" onclick={() => edit(current)}>
          <Plus />Добавить файлы
        </button>
      {:else if panel === "Редактировать" || panel === "Добавить человека"}
        <form onsubmit={preventDefault(savePerson)}>
          {#if !editing && current}
            <label>
              Связь с персоной «{full(current)}»<select bind:value={relation}>
                <option value="">
                  Без связи
                </option>{#if !parents || parents.parents.length < 2}<option>
                    Родитель
                  </option>{/if}<option>Ребёнок</option><option>
                  Супруги
                </option>
              </select>
            </label>
            {#if relation === "Ребёнок" && couples.some((f) => f.parents.length > 1)}
              <label>
                Второй родитель<select bind:value={partner}>
                  <option value="">
                    Не указан
                  </option>{#each tree.people.filter((p) => p.id !== selected && couples.some( (f) => f.parents.includes(p.id) )) as p}<option
                      value={p.id}
                    >
                      {full(p)}
                    </option>{/each}
                </select>
              </label>
            {/if}{/if}
          <div class="pair">
            <label>
              Имя и отчество<input bind:value={draft.name} />
            </label><label>Фамилия<input bind:value={draft.last} /></label>
          </div>
          <label>Девичья фамилия<input bind:value={draft.maiden} /></label>
          <div class="pair">
            <label>
              Пол<select bind:value={draft.sex}>
                <option value="U">Не указан</option><option value="M">
                  Мужской
                </option><option value="F">Женский</option>
              </select>
            </label><label>
              Место рождения<input bind:value={draft.place} />
            </label>
          </div>
          <div class="pair">
            <label>
              Дата рождения<input
                placeholder="1991 или 5 MAR 1991"
                bind:value={draft.born}
              />
            </label><label>
              Дата смерти<input
                placeholder="Если известна"
                disabled={draft.died === "Y"}
                value={draft.died === "Y" ? "" : draft.died}
                oninput={(e) => (draft.died = e.currentTarget.value)}
              />
            </label>
          </div>
          {#if !draft.died || draft.died === "Y"}<label class="unknown">
              <input
                type="checkbox"
                checked={draft.died === "Y"}
                onchange={(e) =>
                  (draft.died = e.currentTarget.checked ? "Y" : "")}
              />Человек умер, дата неизвестна
            </label>{/if}
          <label> Занятие<input bind:value={draft.job} /></label><label>
            Факты и заметки<textarea bind:value={draft.note}></textarea>
          </label>
          <label>
            <span class="upload">
              <Paperclip />Прикрепить фотографии и документы
            </span><input
              hidden
              type="file"
              multiple
              onchange={(e) => {
                attach(e.currentTarget.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
          {#each draft.files as f, i}<div class="row">
              {#if photo(f)}<img
                  class="avatar"
                  alt=""
                  src={url(f)}
                />{/if}{f.name}
              {#if photo(f) && f !== draft.files.find(photo)}<button
                  type="button"
                  onclick={() =>
                    (draft.files = [f, ...draft.files.filter((a) => a !== f)])}
                >
                  На аватар
                </button>{/if}
              <button
                type="button"
                title="Убрать"
                onclick={() =>
                  (draft.files = draft.files.filter((_, j) => j !== i))}
              >
                <X />
              </button>
            </div>{/each}
          <button class="primary">Сохранить</button>
        </form>
      {:else if panel === "Фотографии" || panel === "Документы"}
        <div class="gallery">
          {#each media.filter((m) => photo(m.file) === (panel === "Фотографии")) as m}
            <div>
              <button
                onclick={() =>
                  photo(m.file)
                    ? (preview = m.file)
                    : download(m.file).catch(fail)}
              >
                {#if photo(m.file)}<img
                    src={url(m.file)}
                    alt={m.file.name}
                  />{:else}<FileText />{m.file.name}{/if}
              </button><button onclick={() => open(m.p)}>{full(m.p)}</button>
            </div>
          {:else}<p>
              Вложений пока нет. Добавьте файлы в карточке человека.
            </p>{/each}
        </div>
      {:else if panel === "Удалить человека?"}
        <p>
          Будут удалены {current ? full(current) : ""}, все связи этого человека
          и его файлы.
        </p>
        <button class="primary" onclick={remove}>Удалить</button>
      {:else if panel === "Заменить дерево?"}
        <p>{pending.title} · {pending.people.length} чел.</p>
        <p>
          Текущее дерево будет заменено. Из GEDCOM загружаются основные данные,
          семьи и заметки. Вложения восстанавливаются только из ZIP Treeborn.
        </p>
        <button class="border" onclick={() => output(true)}>
          Сначала сохранить текущее в ZIP
        </button>
        <button
          class="primary"
          onclick={() => {
            release();
            tree = pending;
            selected = root?.id || "";
            close();
            center();
            persist();
          }}
        >
          Заменить дерево
        </button>
      {:else}
        <form
          onsubmit={preventDefault(() => {
            if (panel === "Новое дерево") {
              release();
              tree = { title, people: [], families: [] };
              selected = "";
              center();
            } else tree.title = title;
            persist();
            close();
          })}
        >
          <input placeholder="Название дерева" required bind:value={title} />
          {#if panel === "Новое дерево"}<p>
              Новое дерево заменит текущее вместе со всеми вложениями.
              Предварительно сохраните архив через «Импорт и экспорт».
            </p>{/if}
          <button class="primary">
            {panel === "Новое дерево" ? "Заменить дерево" : "Сохранить"}
          </button>
        </form>
      {/if}
    </article>
  </div>
{/if}
{#if preview}<div class="overlay">
    <button
      class="cover"
      aria-label="Закрыть"
      onclick={() => (preview = undefined!)}
    ></button>
    <article class="light">
      <div class="row">
        <button onclick={() => download(preview).catch(fail)}>
          <Download />{preview.name}
        </button><button onclick={() => (preview = undefined!)}><X /></button>
      </div>
      <img src={url(preview)} alt="" />
    </article>
  </div>{/if}
{#if problem}<button class="error" onclick={() => (problem = "")}>
    {problem}<X />
  </button>{/if}
