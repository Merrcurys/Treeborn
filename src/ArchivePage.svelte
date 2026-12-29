<script lang="ts">
  import { writable } from "./server";
  import {
    Images,
    Files,
    Download,
    FileText,
    Search,
    Folder,
    ChevronRight,
    Settings2,
    Plus,
    ArrowLeft,
    UsersRound,
    UserRound,
    Grid2X2,
    Network,
  } from "@lucide/svelte";
  import { surnameFor } from "./names";
  import {
    type Attachment,
    type Person,
    type Tree,
    attachment,
    photo,
  } from "./tree";
  import { life } from "./view";
  import type { FileEdit, MediaEntry } from "./media";
  import MediaDialog from "./MediaDialog.svelte";

  let {
    mode,
    tree,
    media,
    personTitle,
    open,
    view,
    url,
    save,
    update,
  }: {
    mode: string;
    tree: Tree;
    media: Map<string, MediaEntry>;
    personTitle: (p: Person) => string;
    open: (p: Person) => void;
    view: (f: Attachment) => void;
    url: (f: File) => string;
    save: (f: File) => void;
    update: (edit: FileEdit) => void;
  } = $props();

  const modes = [
    ["family", "По фамилии", UsersRound],
    ["person", "По человеку", UserRound],
    ["all", "Все файлы", Grid2X2],
  ] as const;
  let grouping = $state<string>("family");
  let family = $state<string>(),
    owner = $state<string>();
  let query = $state("");
  let picker: HTMLInputElement;
  let editing = $state<FileEdit>();
  let adding = $state(false);
  let pictures = $derived(mode === "Фотографии");
  const normalize = (s: string) => s.trim().toLocaleLowerCase("ru");
  const surname = (p: Person) => surnameFor(p.last, "M") || "Без фамилии";
  let person = $derived(tree.people.find((p) => p.id === owner));
  let searching = $derived(!!query.trim());
  let all = $derived(
    [...media.values()].filter((e) => e.item.document !== pictures),
  );
  let items = $derived.by(() => {
    const term = normalize(query);
    return all.filter(({ item, people }) => {
      if (term)
        return (
          normalize(item.file.name).includes(term) ||
          normalize(item.note || "").includes(term) ||
          normalize([item.info?.date, item.info?.place].join(" ")).includes(term) ||
          people.some(
            (p) =>
              normalize(surname(p)).includes(term) ||
              normalize(personTitle(p) + " " + (p.maiden || "")).includes(term),
          )
        );
      if (owner !== undefined) return people.some((p) => p.id === owner);
      if (family !== undefined)
        return people.some((p) => normalize(surname(p)) === normalize(family!));
      return true;
    });
  });
  let showFolders = $derived(
    !searching && grouping !== "all" && owner === undefined,
  );
  let byFamily = $derived(grouping === "family" && family === undefined);
  type Group = {
    title: string;
    key: string;
    files: Set<string>;
    cover?: File;
    person?: Person;
  };
  let folders = $derived.by(() => {
    const groups = new Map<string, Group>();
    if (!showFolders) return [];
    for (const { item, people } of items) {
      for (const p of people) {
        if (family !== undefined && normalize(surname(p)) !== normalize(family))
          continue;
        const key = byFamily ? normalize(surname(p)) : p.id;
        if (!groups.has(key))
          groups.set(key, {
            key,
            title: byFamily ? surname(p) : personTitle(p),
            person: byFamily ? undefined : p,
            files: new Set(),
          });
        const g = groups.get(key)!;
        g.files.add(item.id);
        if (!g.cover && photo(item.file)) g.cover = item.file;
      }
    }
    return [...groups.values()].sort((a, b) =>
      a.title.localeCompare(b.title, "ru"),
    );
  });
  const loose = $derived(
    showFolders ? items.filter((e) => !e.people.length) : items,
  );

  function home() {
    family = owner = undefined;
    query = "";
  }
  function add(file?: File) {
    if (!file) return;
    const item = attachment(file);
    if (!pictures) item.document = true;
    adding = true;
    editing = { item, ids: person ? [person.id] : [] };
  }
  function properties({ item, people }: MediaEntry) {
    adding = false;
    editing = { item, ids: people.map((p) => p.id) };
  }
  function apply(edit: FileEdit) {
    update(edit);
    editing = undefined;
    if (owner && !edit.ids.includes(owner)) home();
  }
</script>

<main class="workspace archive">
  <div class="row wrap">
    <h2>
      {#if pictures}<Images />{:else}<Files />{/if}{mode} · {all.length}
    </h2>
    {#if writable()}<button
      class="primary"
      onclick={() => picker.click()}
      disabled={!tree.people.length}
    >
      <Plus />{pictures ? "Добавить фото" : "Добавить документ"}
    </button>{/if}
    <input
      class="picker"
      bind:this={picker}
      type="file"
      aria-label="Выбрать файл"
      accept={pictures
        ? "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif"
        : undefined}
      onchange={(e) => {
        add(e.currentTarget.files?.[0]);
        e.currentTarget.value = "";
      }}
    />
  </div>
  <small class="tree-context"><Network />{tree.title}</small>
  <div class="row wrap tools-archive">
    <div class="seg" role="group" aria-label="Группировка файлов">
      {#each modes as [key, title, Icon]}
        <button
          aria-pressed={grouping === key}
          onclick={() => {
            grouping = key;
            home();
          }}
        >
          <Icon />{title}
        </button>
      {/each}
    </div>
    <label>
      <Search /><input
        type="search"
        aria-label="Поиск в архиве"
        placeholder="Найти по имени или файлу"
        bind:value={query}
      />
    </label>
  </div>
  {#if searching}
    <div class="trail">
      <button onclick={() => (query = "")}><ArrowLeft />Назад</button> Найдено · {items.length}
    </div>
  {:else if family !== undefined || owner !== undefined}
    <div class="trail">
      <button onclick={home}><ArrowLeft />{mode}</button>
      {#if family !== undefined}
        <ChevronRight />
        {#if owner !== undefined}<button onclick={() => (owner = undefined)}>
            {family}
          </button>{:else}<strong>{family}</strong>{/if}
      {/if}
      {#if person}<ChevronRight /><strong>{personTitle(person)}</strong>
        <button class="border" onclick={() => person && open(person)}>
          Карточка
        </button>{/if}
    </div>
  {/if}
  {#if showFolders}
    <div class="collection folders">
      {#each folders as group (group.key)}
        <button
          class="surface folder"
          onclick={() => {
            if (byFamily) family = group.title;
            else owner = group.key;
          }}
        >
          <span class="cover-file">
            {#if group.cover}<img
                loading="lazy"
                src={url(group.cover)}
                alt=""
              />{/if}
            <Folder />
          </span>
          <span class="info">
            <strong>{group.title}</strong>
            {#if group.person && life(group.person)}<small>
                {life(group.person)}
              </small>{/if}
            <small>Файлов · {group.files.size}</small>
          </span>
          <ChevronRight />
        </button>
      {/each}
    </div>
  {/if}
  {#if showFolders && loose.length}<h3>Вложения GEDCOM без привязки</h3>{/if}
  {#if loose.length}
    <div class="collection assets">
      {#each loose as entry (entry.item.id)}
        {const file = $derived(entry.item.file)}
        <div class="surface asset">
          <button
            class="picture"
            onclick={() => (photo(file) ? view(entry.item) : save(file))}
            title={photo(file) ? "Посмотреть" : "Скачать"}
          >
            {#if photo(file)}<img
                loading="lazy"
                src={url(file)}
                alt={file.name}
              />{:else}<FileText />{/if}
          </button>
          <div class="row">
            <div class="info">
              <strong>{file.name}</strong>
              {#if entry.item.info}<small>
                  {[entry.item.info.date, entry.item.info.place].filter(Boolean).join(" · ")}
                </small>{/if}
              {#if entry.item.note}<small
                  style="white-space: pre-wrap; overflow-wrap: anywhere"
                >
                  {entry.item.note}
                </small>{/if}
              <small>
                {(file.size / 1024).toLocaleString("ru", {
                  maximumFractionDigits: 1,
                })} КБ
              </small>
            </div>
            <button title="Скачать файл" onclick={() => save(file)}>
              <Download />
            </button>
          </div>
          <div class="people">
            {#each entry.people as p}
              <button onclick={() => open(p)}>{personTitle(p)}</button>
            {:else}<small>Вложение GEDCOM</small>{/each}
          </div>
          {#if writable()}<button class="settings" onclick={() => properties(entry)}>
            <Settings2 />Свойства
          </button>{/if}
        </div>
      {/each}
    </div>
  {:else if !folders.length}
    <p>
      {searching
        ? "Совпадений нет."
        : "Здесь пока нет файлов. Добавьте их в архив или в карточку человека."}
    </p>
  {/if}
</main>
{#if editing}
  <MediaDialog
    initial={editing}
    people={tree.people}
    title={personTitle}
    {url}
    {adding}
    allowEmpty={!adding && !editing.ids.length}
    {apply}
    close={() => (editing = undefined)}
  />
{/if}

<style>
  .picker {
    display: none;
  }
  .tools-archive {
    margin: 22px 0;
  }
  label,
  .trail,
  .people {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  label {
    width: min(360px, 100%);
  }
  .trail,
  .people {
    flex-wrap: wrap;
    overflow-wrap: anywhere;
  }
  .trail button,
  .people button,
  .settings {
    color: var(--accent);
  }
  .trail :global(svg) {
    width: 16px;
  }
  .collection {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(292px, 100%), 1fr));
    gap: 16px;
    margin: 18px 0;
  }
  .folder {
    justify-content: flex-start;
    text-align: left;
    padding: 14px;
    gap: 14px;
    min-height: 108px;
  }
  .folder:hover,
  .settings:hover {
    background: var(--tint);
  }
  .cover-file {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 68px;
    height: 68px;
    border-radius: 12px;
    background: var(--tint);
  }
  .cover-file img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: inherit;
    position: absolute;
    inset: 0;
  }
  .cover-file :global(svg) {
    width: 32px;
    height: 32px;
  }
  .cover-file img + :global(svg) {
    width: 26px;
    height: 26px;
    padding: 4px;
    position: absolute;
    bottom: -4px;
    right: -4px;
    background: var(--tint);
    border-radius: 8px;
  }
  .info {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .info strong {
    font-size: 15px;
  }
  .info small {
    margin-top: 4px;
    font-size: 12px;
  }
  .asset {
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .picture {
    width: 100%;
    aspect-ratio: 4/3;
    display: grid;
    place-items: center;
    padding: 0;
    overflow: hidden;
    background: var(--page);
    position: relative;
  }
  .picture img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    position: absolute;
  }
  .picture :global(svg) {
    height: 48px;
    width: 48px;
  }
  .people {
    gap: 5px;
  }
  .people button {
    padding: 5px 9px;
    border-radius: 14px;
    background: var(--tint);
    font-size: 12px;
  }
  .settings {
    margin-top: auto;
    border-top: 1px solid var(--stroke);
    border-radius: 0;
    padding: 10px 0 2px;
  }
  @media (max-width: 600px) {
    .seg button {
      padding: 8px;
      font-size: 12px;
    }
  }
</style>
