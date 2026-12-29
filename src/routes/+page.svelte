<script lang="ts">
  import { isTauri } from "@tauri-apps/api/core";
  import { ShieldAlert } from "@lucide/svelte";
  import { mediaIndex, applyFile, type FileEdit } from "../media";
  import ArchivePage from "../ArchivePage.svelte";
  import UpdateButton from "../UpdateButton.svelte";
  import RelativePicker from "../RelativePicker.svelte";
  import { linkRelative } from "../relatives";
  import PersonSheet from "../PersonSheet.svelte";
  import Problems from "../Problems.svelte";
  import { profile, removeAssociations, commitProfile, value, type Profile } from "../facts";
  import { first } from "../gedcom";
  import { localDate } from "../dates";
  import { anonymousNames } from "../anonymous";
  import { gestures } from "../gestures";
  import { treeImage } from "../treeImage";
  import Explore from "../Explore.svelte";
  import Stats from "../Stats.svelte";
  import {
    Square,
    Copy,
    Moon,
    Sun,
    Map as MapIcon,
    CalendarDays,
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
    if (
      [
        "Дерево",
        "Статистика",
        "Карта",
        "Календарь",
        "Проблемы",
        "Фотографии",
        "Документы",
      ].includes(label)
    ) {
      if (label === "Дерево" && page === label) center();
      page = label;
    } else show(label);
  }

  import Backdrop from "../Backdrop.svelte";
  import {
    defaults,
    branchView,
    life,
    displayName,
    cardDates,
    maidenLine,
    memorialRibbon,
  } from "../view";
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
  import {
    createTree, deleteTree, openLibrary, readBackup, saveTree, switchTree, treeInfo,
    type OpenTree, type TreeInfo,
  } from "../library";
  import {
    Network,
    GitFork,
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
    Trash2,
    FileInput,
    FileOutput,
    FolderOpen,
    History,
    FileText,
    FileImage,
    Database,
    FileArchive,
    CloudCheck,
    Pencil,
    FolderPlus,
    Check,
    LocateFixed,
    ArrowDownToLine,
    Focus,
  } from "@lucide/svelte";
  import {
    blank,
    splitGiven,
    layout,
    full,
    photo,
    avatarFile,
    type Attachment,
    type Person,
    type Tree,
  } from "../tree";
  import { archive, ged, download, importData, database, InventoryError } from "../io";
  let diagnosis = $state.raw<InventoryError>();
  import ImportReport from "../ImportReport.svelte";
  let missing = $state(0),
    restoring = $state(false),
    busy = $state(false),
    hasBackup = $state(false);
  import "@fontsource-variable/manrope";
  import "@fontsource/lora/500.css";
  import { hosted, account, admin, writable, manage, roles, logout } from "../server";
  import { LogOut, ShieldCheck as AccountsIcon } from "@lucide/svelte";
  import Accounts from "../Accounts.svelte";
  let invitation = $state<Person>();
  let accountsOpen = $state(false);
  async function signOut() {
    if (await saving || confirm("Правки не сохранены. Всё равно выйти?")) await logout().catch(fail);
  }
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
    preview: Attachment = $state(undefined!);
  import PhotoViewer from "../PhotoViewer.svelte";
  let confirmation = $state("");

  async function removeTree() {
    if (busy || confirmation !== "Удалить" || panel !== "Удалить дерево?") return;
    busy = true;
    try {
      await saving;
      const id = activeId;
      const next = await deleteTree(id, catalog.find((item) => item.id !== id)?.id);
      catalog = catalog.filter((item) => item.id !== id);
      activate(next);
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  let width = $state(1200),
    height = $state(700),
    z = $state(1),
    x = $state(0),
    y = $state(0);
  let picker: HTMLInputElement = $state(undefined!);
  let form = $state<Profile>();
  const nav = [
    ["Дерево", Network],
    ["Люди", UsersRound],
    ["Фотографии", Images],
    ["Документы", Files],
    ["Карта", MapIcon],
    ["Календарь", CalendarDays],
    ["Статистика", ChartNoAxesColumn],
    ["Проблемы", ShieldAlert],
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
  let personalRoot = $state<string>();
  let adminPerson = $state<string>();
  let root = $derived(
    tree.people.find((p) => p.id === (personalRoot ?? tree.root)) ?? tree.people[0],
  );
  let placeholders = $derived(anonymousNames(tree));
  const personTitle = (p: Person) =>
    placeholders.get(p.id)?.replace("\n", " ") ?? full(p);
  let labels = $derived(kinship(tree, root?.id || ""));
  function anchor(id: string) {
    expanded = [];
    if (hosted) personalRoot = id;
    else tree.root = id;
    selected = id;
    center();
    close();
    if (!hosted) persist();
  }
  function roleFor(p: Person) {
    const role = labels.get(p.id);
    return role && placeholders.get(p.id)?.startsWith(role + "\n")
      ? ""
      : role || "";
  }
  let expanded = $state<string[]>([]);
  let branches = $derived(branchView(tree, root?.id || "", view.scope, expanded));
  let visible = $derived(branches.visible);

  function toggleBranch(id: string) {
    const before = graph.nodes.find((n) => n.p.id === id);
    const previousScale = scale;
    expanded = expanded.includes(id)
      ? expanded.filter((key) => key !== id)
      : [...expanded, id];
    const after = graph.nodes.find((n) => n.p.id === id);
    // При перестроении оставляем на месте карточку, с которой начали.
    if (before && after) {
      z = previousScale / fit;
      x += (before.x - after.x) * sx * previousScale;
      y += (before.y - after.y) * sy * previousScale;
    }
    close();
  }
  let colors = $derived.by(() => {
    const result = new Map<string, string>();
    if (view.lineColor === "mono") return result;
    const index = new Map(tree.people.map((p) => [p.id, p]));
    const surnames = new Map<string, string>();
    if (view.lineColor === "surname")
      for (const family of tree.families) {
        const father = family.parents
          .map((id) => index.get(id))
          .find((p) => p?.sex === "M");
        if (father?.last.trim())
          for (const id of family.children) surnames.set(id, father.last);
      }
    for (const p of tree.people) {
      if (view.lineColor === "sex") {
        if (p.sex === "M") result.set(p.id, dark ? "#74bff9" : "#479bda");
        if (p.sex === "F") result.set(p.id, dark ? "#ff98be" : "#dc719f");
      } else if (surnames.has(p.id) || p.last.trim()) {
        let hash = 0;
        for (const c of (surnames.get(p.id) ?? p.last).trim().toLowerCase())
          hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
        result.set(
          p.id,
          "hsl(" + ((hash * 137.508) % 360) + " 59% " + (dark ? 69 : 43) + "%)",
        );
      }
    }
    return result;
  });

  let graph = $derived(layout(visible, view.reverse, colors));
  let current = $derived(tree.people.find((p) => p.id === selected));
  let media = $derived(mediaIndex(tree));
  function updateMedia(edit: FileEdit) {
    applyFile(tree, edit);
    persist();
  }
  let matches = $derived(
    tree.people.filter((p) =>
      [
        personTitle(p),
        p.maiden,
        ...(p.record?.children.filter(n=>n.tag==="NAME").map(n=>n.value.replaceAll("/",""))??[]),
        p.record && value(first(p.record, "NAME"), "NICK"),
      ].some((text) => text?.toLowerCase().includes(query.toLowerCase())),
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
  function countLabel(n: number, one: string, few: string, many: string) {
    const form = new Intl.PluralRules("ru").select(n);
    return n + " " + (form === "one" ? one : form === "few" ? few : many);
  }
  function fail(e: unknown) {
    problem = String(e);
  }
  let activeId = $state("");
  let catalog = $state<TreeInfo[]>([]);
  let saving = Promise.resolve(true);

  function remember(info: TreeInfo) {
    catalog = [info, ...catalog.filter((entry) => entry.id !== info.id)];
  }
  function activate(next: OpenTree) {
    release();
    close();
    activeId = next.id;
    tree = next.tree;
    hasBackup = next.hasBackup;
    remember(treeInfo(activeId, tree));
    adminPerson = next.adminPerson;
    personalRoot = adminPerson ?? account?.person ?? undefined;
    selected = root?.id || "";
    hover = "";
    expanded = [];
    draft = blank();
    form = undefined;
    preview = undefined!;
    pending = { title: "", people: [], families: [] };
    page = "Дерево";
    center();
    status = hosted ? "Сохранено на сервере" : "Сохранено локально";
  }
  onMount(() => {
    async function load() {
      try {
        const library = await openLibrary();
        catalog = library.catalog;
        activate(library.current);
        ready = true;
        status = account ? account.login + " · " + roles[account.role] : "Локальное хранение";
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
  function persist() {
    if (!writable()) return Promise.resolve(false);
    saving = hosted ? saving.then(saveCurrent) : saveCurrent();
    return saving;
  }
  async function saveCurrent() {
    status = "Сохранение…";
    try {
      const snapshot = $state.snapshot(tree);
      await saveTree(activeId, snapshot);
      remember(treeInfo(activeId, snapshot));
      status = hosted ? "Сохранено на сервере" : "Сохранено локально";
      return true;
    } catch (e) {
      status = "Не сохранено";
      fail(e);
      return false;
    }
  }
  // Импорт двух файлов с одинаковым названием не должен создавать
  // неразличимые пункты в списке деревьев.
  function uniqueTitle(name: string, except?: string) {
    const base = name.trim() || "Моё дерево";
    const taken = new Set(catalog.filter((item) => item.id !== except)
      .map((item) => item.title.trim().toLocaleLowerCase("ru")));
    let candidate = base;
    for (let i = 2; taken.has(candidate.toLocaleLowerCase("ru")); i++)
      candidate = base + " (" + i + ")";
    return candidate;
  }
  async function changeTree(target: string | Tree) {
    if (busy || !ready) return;
    if (target === activeId) return close();
    busy = true;
    try {
      // При ошибке записи оставляем текущее дерево и правки на экране.
      if (!(await saving) && !(await persist())) return;
      const next = typeof target === "string"
        ? await switchTree(target)
        : await createTree({ ...$state.snapshot(target), title: uniqueTitle(target.title) });
      activate(next);
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  function close() {
    diagnosis = undefined;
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
  async function imageExport(format: "png" | "jpeg") {
    if (busy) return;
    close();
    busy = true;
    try {
      await download(
        await treeImage(
          graph,
          anonymousNames(tree, true),
          view,
          labels,
          colors,
          dark,
          format,
          tree.title || "Treeborn",
        ),
      );
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  function focus(id: string) {
    page = "Дерево";
    close();
    selected = id;
    if (!visible.people.some((p) => p.id === id)) {
      expanded = [];
      view.scope = "all";
    }
    const n = graph.nodes.find((n) => n.p.id === id);
    if (n) {
      z = 1 / fit;
      x = -n.x * sx;
      y = -n.y * sy;
    }
  }
  function open(p: Person) {
    selected = p.id;
    prepareDraft(p);
    show("Карточка");
  }
  function prepareDraft(p?: Person) {
    draft = p
      ? {
          ...p,
          ...(p.patronymic === undefined ? splitGiven(p.name) : {}),
          files: p.files.map((a) => ({ ...a })),
        }
      : { ...blank(), patronymic: "" };
    form = profile(draft, tree);
    draft.born = localDate(draft.born, draft.birthText);
    if (draft.died !== "Y") draft.died = localDate(draft.died, draft.deathText);
  }
  let relativeGroup = $state<string>();
  function addRelative(group = "") {
    relativeGroup = group;
  }
  function edit(p?: Person, rel = "", sex = "U") {
    editing = !!p;
    prepareDraft(p);
    if (!p) draft.sex = sex;
    relation = rel;
    partner = "";
    show(p ? "Редактировать" : "Добавить человека");
  }
  function savePerson(edits: FileEdit[]) {
    draft.name = draft.name.trim();
    draft.patronymic = draft.patronymic?.trim();
    draft.last = draft.last.trim();
    if (
      !full(draft).trim() &&
      !(editing
        ? relatives.length || (current && !full(current).trim())
        : current && relation)
    ) {
      problem = "Введите имя или фамилию";
      return;
    }
    if (editing && current?.deathPlace !== draft.deathPlace)
      delete draft.deathPoint;
    if (editing && current?.place !== draft.place) delete draft.birthPoint;
    if (form) commitProfile(draft, form, tree);
    if (editing)
      tree.people = tree.people.map((p) => (p.id === draft.id ? draft : p));
    else {
      tree.people = [...tree.people, draft];
      if (current && relation)
        linkRelative(tree, current, draft, relation, partner);
    }
    for (const edit of edits) applyFile(tree, edit);
    selected = draft.id;
    tree = { ...tree };
    close();
    center();
    persist();
  }
  function remove() {
    if (current) removeAssociations(tree, current);
    tree.people = tree.people.filter((p) => p.id !== selected);
    tree.families = tree.families
      .map((f) => ({
        ...f,
        parents: f.parents.filter((id) => id !== selected),
        children: f.children.filter((id) => id !== selected),
      }))
      .filter(
        (f) => f.parents.length + f.children.length > 1,
      );
    expanded = expanded.filter((id) => id !== selected);
    if (personalRoot === selected) personalRoot = undefined;
    if (adminPerson === selected) adminPerson = undefined;
    if (tree.root === selected) {
      expanded = [];
      tree.root = tree.people[0]?.id;
    }
    selected = root?.id || "";
    close();
    center();
    persist();
  }
  async function loadFiles(files: File[]) {
    if (busy) return;
    busy = true;
    try {
      const data = files.filter((f) =>
        /\.(ged|gedcom|gdz|zip|db|sqlite|sqlite3)$/i.test(f.name),
      );
      if (data.length !== 1)
        throw Error(
          "Выберите один файл дерева и при необходимости его фотографии и документы.",
        );
      const result = await importData(
        data[0],
        files.filter((f) => f !== data[0]),
      );
      pending = result.tree;
      missing = result.missing;
      restoring = false;
      show("Импорт дерева");
    } catch (e) {
      if (e instanceof InventoryError) {
        show("Проверка файла");
        diagnosis = e;
      } else fail(e);
    } finally {
      busy = false;
    }
  }
  async function restore() {
    if (busy) return;
    busy = true;
    try {
      pending = await readBackup(activeId);
      restoring = true;
      missing = 0;
      show("Резервная копия");
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  async function replaceTree(next: Tree) {
    if (busy) return;
    busy = true;
    try {
      await saving;
      const snapshot = $state.snapshot(next);
      snapshot.title = uniqueTitle(snapshot.title, activeId);
      await saveTree(activeId, snapshot, $state.snapshot(tree));
      activate({ id: activeId, tree: snapshot, hasBackup: true });
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  async function output(format: "zip" | "5.5.1" | "7.0" | "sqlite") {
    if (busy) return;
    busy = true;
    close();
    try {
      const current = $state.snapshot(tree);
      const data =
        format === "zip"
          ? new Uint8Array(await archive(current))
          : format === "sqlite"
            ? new Uint8Array(await database(current))
            : ged(current, format);
      const ext =
        format === "zip" || format === "sqlite"
          ? "." + format
          : "-" + format + ".ged";
      await download(
        new File([data], current.title.replace(/[\\/:*?"<>|]/g, "_") + ext),
      );
    } catch (e) {
      fail(e);
    } finally {
      busy = false;
    }
  }
  function rename() {
    title = tree.title;
    show("Название дерева");
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
      if (preview) preview = undefined!;
      else close();
    }
  }}
/>
{#snippet avatar(p: Person)}
  {const file = $derived(avatarFile(p))}
  {#if file && p.portrait}
    {const position = $derived(p.portrait.x*100+"% "+p.portrait.y*100+"%")}
    <span class="avatar portrait-frame">
      <img src={url(file)} alt=""
        style:object-position={position}
        style:transform-origin={position}
        style:transform={"scale("+p.portrait.zoom+")"} />
    </span>
  {:else}<span class="avatar">{p.name[0]}{p.last[0] || ""}</span>{/if}
{/snippet}
<header data-tauri-drag-region class={{ custom }}>
  <div class="brand" data-tauri-drag-region>
    <img src="/tree.svg" alt="" />Treeborn
  </div>
  <nav inert={busy || !ready}>
    {#each nav as [label, Icon]}<button
        class={{ active: label === page }}
        title={label}
        onclick={() => navigate(label)}
      >
        <Icon /><span>{label}</span>
      </button>{/each}
    {#if admin()}
      <button title="Пользователи" onclick={() => {close();accountsOpen=true}}><AccountsIcon/><span>Пользователи</span></button>
    {/if}
  </nav>
  <div class="dragspace" data-tauri-drag-region></div>
  <div class="tools" inert={busy || !ready}>
    {#if account}<button title={"Выйти · "+account.login+" · "+roles[account.role]} aria-label="Выйти" disabled={busy} onclick={signOut}><LogOut/></button>{/if}
    {#if appWindow}<UpdateButton save={async () => {
      await saving;
      return persist();
    }} backup={() => output("zip")} />{/if}
    <button
      title={dark ? "Светлая тема" : "Тёмная тема"}
      onclick={() => (dark = !dark)}
    >
      {#if dark}<Sun />{:else}<Moon />{/if}
    </button>
    <button title="Поиск" onclick={() => show("Поиск")}><Search /></button>
    <button
      class="border"
      disabled={busy || !ready}
      title={manage() ? "Импорт и экспорт" : "Экспорт"}
      aria-label={manage() ? "Импорт и экспорт" : "Экспорт"}
      aria-expanded={menu === "file"}
      onclick={() => (menu = menu === "file" ? "" : "file")}
    >
      <ArrowDownToLine /><span>{manage() ? "Импорт и экспорт" : "Экспорт"}</span><ChevronDown size={15} />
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
  multiple
  onchange={() => {
    if (picker.files?.length) loadFiles(Array.from(picker.files));
    picker.value = "";
  }}
/>
{#if page === "Фотографии" || page === "Документы"}
  {#key page}<ArchivePage
      mode={page}
      {media}
      {personTitle}
      {tree}
      update={updateMedia}
      {open}
      {url}
      view={(file) => (preview = file)}
      save={(file) => download(file).catch(fail)}
    />{/key}
{:else if page === "Проблемы"}<Problems {tree} {open} />
{:else if page === "Статистика"}<Stats
    {tree}
    {avatar}
    showPerson={open}
    root={root?.id || ""}
  />{:else if page !== "Дерево"}{#key page}<Explore
      {tree}
      root={root?.id || ""}
      mode={page}
      {persist}
      {open}
    />{/key}{:else}
  <section inert={busy || !ready} class={{ dots: view.dots, horizontal: view.horizontal }}>
    <div class="bar">
      <div>
        <button
          class="heading"
          aria-expanded={menu === "title"}
          title="Мои деревья"
          onclick={() => (menu = menu === "title" ? "" : "title")}
        >
          <span>{tree.title || "Моё дерево"}</span><ChevronDown />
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
        {#if writable()}<button class="primary" disabled={!ready} onclick={() => edit()}>
          <Plus />Добавить
        </button>{/if}
      </div>
    </div>
    <div
      class="canvas"
      role="application"
      bind:clientWidth={width}
      bind:clientHeight={height}
      {@attach (el) =>
        gestures(
          el,
          (dx, dy) => {
            x += dx;
            y += dy;
          },
          (factor, dx, dy) => zoom(z * factor, dx, dy),
          center,
        )}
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
            {const role = $derived(view.relations ? roleFor(p) : "")}
            {const dates = $derived(cardDates(p, view.dates))}
            {const portrait = $derived(view.avatars && !!avatarFile(p))}
            {const memorial = $derived(view.ribbon && !!p.died)}
            <div
              class={["node", { selected: selected === p.id }]}
              style:left={nx * sx + "px"}
              style:top={ny * sy + "px"}
            >
              <button
                class={[
                  "person",
                  {
                    anonymous: placeholders.has(p.id),
                    memorial,
                    portrait,
                  },
                ]}
                onclick={() => open(p)}
                onpointerenter={() => (hover = p.id)}
                onpointerleave={() => (hover = "")}
                title={[
                  role,
                  personTitle(p),
                  view.maiden ? maidenLine(p) : "",
                  life(p),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {#if memorial}
                  <svg
                    class="ribbon"
                    aria-hidden="true"
                    style:width={memorialRibbon.side + "px"}
                    style:height={memorialRibbon.side + "px"}
                    viewBox={`0 0 ${memorialRibbon.side} ${memorialRibbon.side}`}
                  >
                    <path d={memorialRibbon.path} fill={memorialRibbon.color(dark)} />
                  </svg>
                {/if}
                {#if portrait}{@render avatar(p)}{/if}
                {#if role}<em>{role}</em>{/if}
                <strong class={{ tight: full(p).length > 27 }}>
                  {#if placeholders.has(p.id)}{placeholders.get(
                      p.id,
                    )}{:else}{p.last}{#if p.last && displayName(p, view.patronymic)}<br
                      />{/if}{displayName(p, view.patronymic)}{/if}
                </strong>
                {#if view.maiden && maidenLine(p)}<i class="maiden">
                    {maidenLine(p)}
                  </i>{/if}
                {#if dates}<small>{dates}</small>{/if}
              </button>
              {#if branches.hidden.has(p.id) || expanded.includes(p.id)}
                {const unfolded = $derived(expanded.includes(p.id))}
                <button
                  class={["branch-toggle", { unfolded }]}
                  aria-expanded={unfolded}
                  title={(unfolded ? "Свернуть ветвь" : "Скрытая ветвь") + " · " + personTitle(p)}
                  onclick={() => {
                    if (unfolded) toggleBranch(p.id);
                    else {
                      selected = p.id;
                      show("Скрытая ветвь");
                    }
                  }}
                >
                  {#if unfolded}<Minus />{:else}<GitFork />{/if}
                </button>
              {/if}
              {#if writable()}<button
                class="add"
                title="Добавить родственника"
                onclick={() => {
                  selected = p.id;
                  addRelative();
                }}
              >
                <Plus />
              </button>{/if}
            </div>
          {/each}
        </div>
      </div>
      {#if ready && !tree.people.length && !writable()}<p>В этом дереве пока нет людей.</p>{/if}
      {#if ready && !tree.people.length && writable()}<button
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
        </button><button
          title="Масштаб дерева · прокрутка двумя пальцами или Ctrl + / −"
          onclick={() => zoom(1)}
        >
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
  <div class={"menu " + menu} inert={busy}>
    {#if menu === "view"}{#if root}<label>
          Считать родство от<select
            value={root.id}
            onchange={(e) => anchor(e.currentTarget.value)}
          >
            {#each tree.people as p}<option value={p.id}>
                {personTitle(p)}
              </option>{/each}
          </select>
        </label>{/if}
      <label>
        Отображение<select bind:value={view.scope} onchange={() => {
          expanded = [];
          center();
        }}>
          <option value="all">Все родственники</option>
          <option value="compact">Все родственники · сокращённо</option>
          <option value="direct">
            Только прямые родственники
          </option><option value="children">
            Прямые родственники и их дети
          </option>
        </select>
      </label>
      {#if view.scope === "compact"}
        <small>Кровные родственники и их супруги. Нажмите на значок ветви, чтобы увидеть родню супруга.</small>
      {/if}
      {#if expanded.length}
        <button onclick={() => { expanded = []; center(); }}>Свернуть раскрытые ветви</button>
      {/if}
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
            : "Цвет линии ребёнка соответствует фамилии отца, если она известна."}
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
      <h3>Мои деревья</h3>
      <div class="tree-list">
        {#each catalog as item (item.id)}
          <button
            aria-current={item.id === activeId ? "true" : undefined}
            onclick={() => changeTree(item.id)}
          >
            <Network />
            <span>{item.title}<small>{countLabel(item.count, "человек", "человека", "человек")}</small></span>
            {#if item.id === activeId}<Check />{/if}
          </button>
        {/each}
      </div>
      {#if manage()}<button onclick={() => {
        title = "";
        show("Новое дерево");
      }}>
        <FolderPlus />Новое дерево
      </button>
      <button onclick={rename}><Pencil />Переименовать</button>
      <button class="danger" onclick={() => {
        confirmation = "";
        show("Удалить дерево?");
      }}><Trash2 />Удалить дерево</button>{/if}
    {:else}
      {#if manage()}<div role="group" aria-labelledby="import-title">
        <h3 id="import-title"><FileInput />Импорт</h3>
        <button
          onclick={() => {
            close();
            picker.click();
          }}
        >
          <FolderOpen />Открыть GEDCOM, ZIP или SQLite
        </button>
        {#if hasBackup}
          <button onclick={restore}>
            <History />Восстановить резервную копию
          </button>
        {/if}
      </div>{/if}
      <div role="group" aria-labelledby="export-title">
        <h3 id="export-title"><FileOutput />Экспорт</h3>
        <button onclick={() => output("5.5.1")}>
          <FileText />GEDCOM 5.5.1 без вложений
        </button>
        <button onclick={() => output("7.0")}>
          <FileText />GEDCOM 7.0 без вложений
        </button>
        <button onclick={() => output("sqlite")}>
          <Database />База SQLite с файлами
        </button>
        <button onclick={() => output("zip")}>
          <FileArchive />ZIP со всеми файлами
        </button>
        <button disabled={!graph.nodes.length} onclick={() => imageExport("png")}>
          <FileImage />Дерево в PNG
        </button>
        <button disabled={!graph.nodes.length} onclick={() => imageExport("jpeg")}>
          <FileImage />Дерево в JPEG
        </button>
      </div>
    {/if}
  </div>
{/if}
{#if panel}
  <div class="overlay">
    <button class="cover" aria-label="Закрыть" onclick={close}></button>
    {#if form && ["Карточка", "Редактировать", "Добавить человека"].includes(panel)}
      {#key draft.id}
        <PersonSheet
          invite={async () => {const person=current; if(await saving && current===person){invitation=person;close();accountsOpen=true}}}
          {personTitle}
          {tree}
          {current}
          bind:draft
          bind:form
          bind:relation
          bind:partner
          creating={panel === "Добавить человека"}
          editing={panel !== "Карточка"}
          roleLabel={current ? roleFor(current) : ""}
          isRoot={root?.id === selected}
          {close}
          {open}
          {edit}
          {addRelative}
          {media}
          {avatar}
          {url}
          save={savePerson}
          focus={() => focus(selected)}
          anchor={() => anchor(selected)}
          remove={() => show("Удалить человека?")}
          viewFile={(item) => (photo(item.file) ? (preview = item) : download(item.file).catch(fail))}
        />
      {/key}
    {:else}
      <article>
        <div class="row">
          <h2>{panel}</h2>
          <button title="Закрыть" onclick={close}><X /></button>
        </div>
        {#if panel === "Скрытая ветвь" && current}
          <h3>{personTitle(current)}</h3>
          <div class="branch-actions">
            <button class="border" aria-label="Развернуть" onclick={() => toggleBranch(selected)}>
              <GitFork /><span>Развернуть<small>Показать ветвь на этом дереве</small></span>
            </button>
            <button class="border" aria-label="Открыть" onclick={() => anchor(selected)}>
              <Focus /><span>Открыть<small>Построить дерево от этого человека</small></span>
            </button>
          </div>
        {:else if panel === "Поиск" || panel === "Люди"}
          <small class="tree-context"><Network />{tree.title}</small>
          <input placeholder="Введите имя или фамилию" bind:value={query} />
          {#each matches as p}<div class="row">
              <button onclick={() => open(p)}>
                {@render avatar(p)}{personTitle(p)}
              </button><button title="На дереве" onclick={() => focus(p.id)}>
                <Focus />
              </button>
            </div>{:else}<p>Никого не найдено</p>{/each}
        {:else if panel === "Удалить дерево?"}
          <form onsubmit={preventDefault(removeTree)}>
            <p>Дерево <strong>«{tree.title || "Моё дерево"}»</strong>, все его карточки, вложения {hosted ? "и аккаунты этого дерева, а также резервная копия" : "и локальная резервная копия"} будут удалены без возможности восстановления.</p>
            {#if catalog.length === 1}<small>Вместо последнего дерева откроется новое пустое дерево.</small>{/if}
            <label>Введите слово «Удалить»
              <input autocomplete="off" bind:value={confirmation} />
            </label>
            <div class="row">
              <button type="button" onclick={close} disabled={busy}>Отмена</button>
              <button class="primary" style="background:#a02e2e;color:white" disabled={busy || confirmation !== "Удалить"}>Удалить дерево</button>
            </div>
          </form>
        {:else if panel === "Удалить человека?"}
          <p>
            Будут удалены {current ? personTitle(current) : ""}, все связи этого
            человека и его файлы.
          </p>
          <button class="primary" onclick={remove}>Удалить</button>
        {:else if panel === "Проверка файла" && diagnosis}
          <p>Количество записей в файле не совпадает с сохранённой описью.</p>
          <ul>{#each diagnosis.differences as line}<li>{line}</li>{/each}</ul>
          {#if diagnosis.events.length}
            <strong>События есть в записях GEDCOM, но отсутствуют в списке событий карточки</strong>
            <ul>{#each diagnosis.events as event}<li>{event}</li>{/each}</ul>
          {/if}
          {#if diagnosis.repaired}
            <p>После восстановления связей все показатели совпадают. Исправление применяется только к копии в памяти. На следующем шаге выберите способ импорта.</p>
          {:else}
            <p>Безопасно восстановить все данные не удалось. Выберите другую копию дерева. Исходный файл и текущее дерево не изменены.</p>
          {/if}
          <div class="row wrap" style="margin-top: 20px">
            <button onclick={close}>Отмена</button>
            {#if diagnosis.repaired}
              <button class="primary" onclick={() => {
                if (!diagnosis?.repaired) return;
                pending = diagnosis.repaired;
                missing = 0;
                restoring = false;
                show("Импорт дерева");
              }}>Исправить и продолжить</button>
            {/if}
          </div>
        {:else if panel === "Импорт дерева" || panel === "Резервная копия"}
          {#if hosted}<p>При замене, восстановлении или объединении дерева доступ его пользователей будет отключён. Проверьте данные и включите аккаунты заново в разделе «Пользователи».</p>{/if}
          <ImportReport
            {tree}
            incoming={pending}
            {missing}
            {busy}
            restore={restoring}
            accept={replaceTree}
            separate={() => changeTree(pending)}
            backup={() => output("zip")}
          />
        {:else}
          <form
            onsubmit={preventDefault(() => {
              if (!title.trim() || busy) return;
              if (panel === "Новое дерево") {
                changeTree({ title, people: [], families: [] });
                return;
              }
              tree.title = uniqueTitle(title, activeId);
              persist();
              close();
            })}
          >
            <input placeholder="Название дерева" required bind:value={title} />
            {#if panel === "Новое дерево"}
              <p>Текущее дерево останется в списке «Мои деревья» вместе с людьми и файлами.</p>
            {/if}
            <button class="primary" disabled={!title.trim() || busy}>
              {panel === "Новое дерево" ? "Создать дерево" : "Сохранить"}
            </button>
          </form>
        {/if}
      </article>
    {/if}
  </div>
{/if}
{#if relativeGroup !== undefined && current}
  <RelativePicker
    {tree}
    person={current}
    title={personTitle(current)}
    group={relativeGroup}
    {avatar}
    cancel={() => (relativeGroup = undefined)}
    choose={(rel, sex) => {
      relativeGroup = undefined;
      edit(undefined, rel, sex);
    }}
  />
{/if}
{#if preview}<div class="overlay">
    <button
      class="cover"
      aria-label="Закрыть"
      onclick={() => (preview = undefined!)}
    ></button>
    <PhotoViewer item={preview} src={url(preview.file)}
      save={() => download(preview.file).catch(fail)}
      close={() => (preview = undefined!)} />
  </div>{/if}
{#if problem}<button class="error" onclick={() => (problem = "")}>
    {problem}<X />
  </button>{/if}

{#if accountsOpen && admin()}
  <Accounts {tree} {personTitle} treeId={activeId} person={invitation}
    {adminPerson}
    linked={(id) => {
      adminPerson = personalRoot = id || undefined;
      selected = id || tree.root || tree.people[0]?.id || "";
      expanded = [];
      center();
    }}
    close={() => {accountsOpen=false;invitation=undefined}}/>
{/if}
