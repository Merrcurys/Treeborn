<script lang="ts">
  import { type Snippet, tick } from "svelte";
  import {
    UserRound,
    UsersRound,
    NotebookPen,
    Files,
    BookOpen,
    CalendarDays,
    History,
    IdCard,
    Plus,
    Pencil,
    Focus,
    Trash2,
    X,
    Check,
    Paperclip,
    Download,
    ChevronRight,
    Network,
  } from "@lucide/svelte";
  import { full, photo, sexText, type Person, type Tree } from "./tree";
  import { life, maidenLine } from "./view";
  import {
    closeFamily,
    timeline,
    references,
    value,
    type Profile,
  } from "./facts";
  import { details, node, pointer } from "./gedcom";
  import { localDate, lifeDates, visibleDate } from "./dates";
  import PersonalFields from "./PersonalFields.svelte";
  import ProfileFields from "./ProfileFields.svelte";

  let {
    tree,
    current,
    draft = $bindable(),
    form = $bindable(),
    relation = $bindable(),
    partner = $bindable(),
    editing,
    creating,
    roleLabel,
    personTitle,
    isRoot,
    open,
    edit,
    close,
    attach,
    avatar,
    url,
    save,
    focus,
    anchor,
    remove,
    viewFile,
  }: {
    tree: Tree;
    current?: Person;
    draft: Person;
    form: Profile;
    relation: string;
    partner: string;
    editing: boolean;
    creating: boolean;
    roleLabel: string;
    personTitle: (p: Person) => string;
    isRoot: boolean;
    open: (p: Person) => void;
    edit: (p?: Person, rel?: string) => void;
    close: () => void;
    attach: (list: FileList | null) => void;
    avatar: Snippet<[Person]>;
    url: (f: File) => string;
    save: () => void;
    focus: () => void;
    anchor: () => void;
    remove: () => void;
    viewFile: (f: File) => void;
  } = $props();

  const tabs = [
    ["Обзор", UserRound],
    ["События", CalendarDays],
    ["Семья", UsersRound],
    ["Заметки", NotebookPen],
    ["Источники", BookOpen],
    ["Файлы", Files],
  ] as const;
  let tab = $state<string>("Обзор");
  let body: HTMLDivElement;
  let family = $derived(closeFamily(tree, current?.id || ""));
  let dates = $derived(lifeDates(draft.born, draft.died));
  let events = $derived(current ? timeline(current, tree) : []);
  let sources = $derived(
    tree.records?.filter((n) => n.tag === "SOUR" && n.id) ?? [],
  );
  let notes = $derived(
    references(tree, form, "NOTE").filter(
      (l) => !editing || pointer(l.citation.value) || l.context !== "Карточка",
    ),
  );
  let source = $state("");
  let facts = $derived(
    [
      ["Обиходное имя", form.nick],
      ["Вероисповедание", form.faith],
      ["Профессия", draft.job],
      ["Место рождения", draft.place],
      ["Место смерти", draft.deathPlace],
    ].filter(([_, v]) => v),
  );

  async function select(label: string) {
    tab = label;
    await tick();
    body?.scrollTo(0, 0);
  }
  function changeMode() {
    if (editing) {
      if (current && !creating) open(current);
      else close();
    } else edit(current);
    body.scrollTop = 0;
  }
</script>

{#snippet linkFields()}
  {#if current}
    <div class="block">
      <h3><UsersRound />Родство</h3>
      <label>
        Связь с персоной «{personTitle(current)}»
        <select bind:value={relation}>
          <option value="">Без связи</option>
          {#if family[0].add}<option>Родитель</option>{/if}
          <option>Ребёнок</option><option>Супруги</option>
        </select>
      </label>
      {#if relation === "Ребёнок" && family[2].people.length}
        <label>
          Второй родитель<select bind:value={partner}>
            <option value="">Неизвестно</option>
            {#each family[2].people as person}<option value={person.id}>
                {personTitle(person)}
              </option>{/each}
          </select>
        </label>
      {/if}
    </div>
  {:else}<div class="block">
      Это первый человек в дереве. Родственников можно добавить после
      сохранения.
    </div>{/if}
{/snippet}

{#snippet history(limit?: number)}
  <div class="block">
    <h3><History />Хронология</h3>
    <div class="timeline">
      {#each events.slice(0, limit) as event}
        <div>
          {#if visibleDate(event.date)}<small>
              {localDate(event.date, event.dateText)}
            </small>{/if}
          <b>{event.title}</b>{event.text ? " · " + event.text : ""}
        </div>
      {:else}<small>Событий пока нет.</small>{/each}
    </div>
    {#if limit && events.length > limit}<button
        type="button"
        class="more"
        onclick={() => select("События")}
      >
        Все события ({events.length})<ChevronRight />
      </button>{/if}
  </div>
{/snippet}

<article
  class="sheet"
  aria-label={creating
    ? "Добавить человека"
    : editing
      ? "Редактировать"
      : "Карточка"}
>
  <div class="top">
    <div class="identity">
      {#if full(draft) || draft.files.some(photo)}{@render avatar(
          draft,
        )}{:else}<span class="avatar"><UserRound /></span>{/if}
      <div class="name">
        <h2>
          {!editing && current
            ? personTitle(current)
            : full(draft) || (creating ? "Новый человек" : "Без имени")}
        </h2>
        {#if maidenLine(draft)}<i class="maiden">{maidenLine(draft)}</i>{/if}
        <div class="chips">
          {#if !creating && roleLabel}<span>{roleLabel}</span>{/if}
          {#if !editing}<span>{sexText(draft.sex)}</span>{/if}
          {#if dates}<small>{dates}</small>{/if}
          {#if editing}<small>
              {creating ? "Добавление в дерево" : "Редактирование"}
            </small>{/if}
        </div>
      </div>
      {#if !editing}
        <button
          type="button"
          class="primary modify"
          aria-label="Изменить"
          onclick={changeMode}
        >
          <Pencil /><span>Изменить</span>
        </button>
      {/if}
      <button type="button" class="close" title="Закрыть" onclick={close}>
        <X />
      </button>
    </div>
    <div class="tabs" role="group" aria-label="Разделы карточки">
      {#each tabs as [label, Icon]}
        <button
          type="button"
          aria-label={label}
          aria-pressed={tab === label}
          onclick={() => select(label)}
        >
          <Icon />{label}{#if label === "Файлы" && draft.files.length}<span>
              {draft.files.length}
            </span>{/if}
        </button>
      {/each}
    </div>
  </div>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      if (editing) save();
    }}
  >
    <div class="body" bind:this={body}>
      {#if tab === "Обзор"}
        {#if editing}
          {#if creating && current}{@render linkFields()}{/if}
          {#if creating && relation && !full(draft)}
            <small>
              Если имя неизвестно, укажите пол и сохраните карточку. В дереве
              появится пунктирная рамка и подпись по родству.
            </small>
          {/if}
          <PersonalFields bind:draft bind:form />
        {:else}
          <div class="tools-row">
            <button class="border" type="button" onclick={focus}>
              <Focus />На дереве
            </button>
            <button
              class="border"
              type="button"
              onclick={() => edit(undefined, "Ребёнок")}
            >
              <Plus />Родственник
            </button>
            {#if !isRoot}<button type="button" onclick={anchor}>
                <Network />Считать родство от этого человека
              </button>{/if}
            <button
              type="button"
              class="danger"
              title="Удалить"
              onclick={remove}
            >
              <Trash2 />
            </button>
          </div>
          {#if facts.length || form.private || form.outside || draft.note || draft.died === "Y"}
            <div class="block">
              <h3><IdCard />Основные данные</h3>
              {#if facts.length}<div class="pair">
                  {#each facts as [label, text]}
                    <div><small>{label}</small><strong>{text}</strong></div>
                  {/each}
                </div>{/if}
              {#if form.private || form.outside || draft.died === "Y"}
                <div class="chips">
                  {#if draft.died === "Y"}<span>Нет в живых</span>{/if}
                  {#if form.outside}<span>Внебрачный ребёнок</span>{/if}
                  {#if form.private}<span>Конфиденциальная персона</span>{/if}
                </div>{/if}
              {#if draft.note}<button
                  type="button"
                  class="excerpt"
                  onclick={() => select("Заметки")}
                >
                  <NotebookPen /><span>{draft.note}</span><ChevronRight />
                </button>{/if}
            </div>
          {/if}
          {@render history(4)}
        {/if}
      {:else if tab === "События" && !editing}
        {@render history()}
      {:else if (tab === "События" || tab === "Заметки") && editing}
        <div class="block">
          {#if tab === "События"}<h3>
              <CalendarDays />События жизни и другие факты
            </h3>
            <button type="button" class="more" onclick={() => select("Обзор")}>
              Рождение и смерть на вкладке «Обзор»<ChevronRight />
            </button>
          {:else}<h3><NotebookPen />Заметки</h3>{/if}
          <ProfileFields
            {tab}
            {tree}
            bind:form
            bind:job={draft.job}
            bind:note={draft.note}
          />
        </div>
        {#if tab === "Заметки"}{@render linkedNotes(true)}{/if}
      {:else if tab === "Семья"}
        {#if creating}{@render linkFields()}{:else}
          {#if editing}<small>
              Чтобы перейти к родственнику или добавить нового, сначала
              сохраните изменения.
            </small>{/if}
          {#each family as group}
            {#if group.people.length || group.add}
              <div class="block">
                <div class="row">
                  <h3><UsersRound />{group.title}</h3>
                  {#if !editing && group.add}<button
                      type="button"
                      class="more"
                      onclick={() => edit(undefined, group.add)}
                    >
                      <Plus />Добавить
                    </button>{/if}
                </div>
                {#each group.people as p}
                  <button
                    class="relative"
                    type="button"
                    disabled={editing}
                    onclick={() => open(p)}
                  >
                    {@render avatar(p)}<span>
                      {personTitle(p)}{#if life(p)}<small>{life(p)}</small>{/if}
                    </span>{#if !editing}<ChevronRight />{/if}
                  </button>
                {:else}<small>Нет записей</small>{/each}
              </div>
            {/if}
          {/each}
        {/if}
      {:else if tab === "Заметки"}
        {@render linkedNotes(false)}
      {:else if tab === "Источники"}
        <div class="block">
          <h3><BookOpen />Источники</h3>
          {#each references(tree, form, "SOUR") as link}
            <div class="row">
              <div><small>{link.context}</small>{link.text}</div>
              {#if editing && form.rec.children.includes(link.citation)}
                <button
                  type="button"
                  title="Убрать ссылку"
                  onclick={() =>
                    (form.rec.children = form.rec.children.filter(
                      (n) => n !== link.citation,
                    ))}
                >
                  <X />
                </button>
              {/if}
            </div>
          {:else}<small>К карточке пока не привязаны источники.</small>{/each}
          {#if editing && sources.length}
            <label>
              Источник из дерева<select bind:value={source}>
                <option value="">Выберите источник</option>
                {#each sources as n}<option value={n.id}>
                    {value(n, "TITL") || n.value || n.id}
                  </option>{/each}
              </select>
            </label>
            <button
              type="button"
              class="border"
              disabled={!source ||
                form.rec.children.some(
                  (n) => n.tag === "SOUR" && n.value === source,
                )}
              onclick={() => {
                form.rec.children.push(node("SOUR", source));
                source = "";
              }}
            >
              <Plus />Добавить ссылку
            </button>
          {/if}
          {#if !editing && current}
            <details>
              <summary>События, заметки и источники GEDCOM</summary>
              <p>{details(tree, current)}</p>
            </details>
          {/if}
        </div>
      {:else if tab === "Файлы"}
        <div class="block">
          <h3><Files />Фотографии и документы</h3>
          {#if editing}
            <label class="drop">
              <Paperclip />Перетащите файлы сюда или нажмите, чтобы выбрать
              <input
                aria-label="Прикрепить фотографии и документы"
                type="file"
                multiple
                onchange={(e) => {
                  attach(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          {:else}<button type="button" class="border" onclick={changeMode}>
              <Plus />Добавить файлы
            </button>{/if}
          {#each draft.files as f, i}
            <div class="row">
              <button class="file" type="button" onclick={() => viewFile(f)}>
                {#if photo(f)}<img
                    class="avatar"
                    alt=""
                    src={url(f)}
                  />{:else}<Download />{/if}{f.name}
              </button>
              {#if editing}
                {#if photo(f) && f !== draft.files.find(photo)}<button
                    type="button"
                    onclick={() =>
                      (draft.files = [
                        f,
                        ...draft.files.filter((_, index) => index !== i),
                      ])}
                  >
                    На аватар
                  </button>{/if}
                <button
                  type="button"
                  title="Убрать"
                  onclick={() =>
                    (draft.files = draft.files.filter(
                      (_, index) => index !== i,
                    ))}
                >
                  <X />
                </button>
              {/if}
            </div>
          {:else}<small>Вложений пока нет.</small>{/each}
        </div>
      {/if}
    </div>
    {#if editing}
      <div class="buttons">
        <button type="button" onclick={changeMode}>Отмена</button>
        <button type="submit" class="primary"><Check />Сохранить</button>
      </div>
    {/if}
  </form>
</article>

{#snippet linkedNotes(extra: boolean)}
  {#if notes.length || !extra}
    <div class="block">
      <h3><NotebookPen />{extra ? "Связанные заметки" : "Заметки"}</h3>
      {#each notes as link}<div>
          <small>
            {link.context}{pointer(link.citation.value)
              ? " · Общая заметка"
              : ""}
          </small>
          <p>{link.text}</p>
        </div>
      {:else}<small>Заметок пока нет.</small>{/each}
    </div>
  {/if}
{/snippet}

<style>
  .sheet {
    width: min(780px, 96vw);
    height: min(880px, 94dvh);
    padding: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--stroke);
    border-radius: 20px;
  }
  .top {
    background: var(--surface);
    border-bottom: 1px solid var(--stroke);
  }
  .identity,
  .chips,
  .tabs,
  .buttons,
  .tools-row {
    display: flex;
    align-items: center;
  }
  .identity {
    padding: 20px 20px 10px;
    gap: 12px;
  }
  .identity :global(.avatar) {
    width: 60px;
    height: 60px;
    background: var(--tint);
    color: var(--accent);
    font-size: 20px;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  h2 {
    font-size: clamp(18px, 3vw, 23px);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .chips {
    gap: 6px;
    flex-wrap: wrap;
  }
  .name .chips {
    margin-top: 5px;
  }
  .name .chips small {
    max-height: 2.8em;
    overflow: hidden;
  }
  .chips span {
    padding: 3px 8px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 700;
    color: var(--accent);
    background: var(--tint);
  }
  .sheet small {
    font-size: 13px;
  }
  .tabs {
    padding: 0 12px;
    gap: 2px;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .tabs button {
    border-radius: 8px 8px 0 0;
    padding: 13px 10px;
    flex: 1;
    gap: 6px;
    border-bottom: 3px solid transparent;
    font-size: 13px;
  }
  .tabs button[aria-pressed="true"] {
    color: var(--accent);
    border-bottom-color: var(--accent);
    font-weight: 800;
  }
  .tabs span {
    opacity: 0.7;
  }
  form {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    gap: 0;
  }
  .body {
    display: flex;
    flex-direction: column;
    flex: 1;
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--page);
    gap: 14px;
    padding: 18px;
    scrollbar-width: thin;
  }
  .body :global(.block) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 15px;
    padding: 20px;
    background: var(--surface);
    border-radius: 16px;
    border: 1px solid var(--stroke);
    box-shadow: var(--soft);
  }
  .body :global(h3) {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 17px;
    margin: 0;
  }
  .body :global(h3 svg) {
    width: 32px;
    height: 32px;
    padding: 6px;
    border-radius: 10px;
    stroke-width: 1.9;
    background: var(--tint);
    color: var(--accent);
    flex: none;
  }
  .body :global(input:not([type="checkbox"])),
  .body :global(select),
  .body :global(textarea) {
    font-size: 14px;
    font-weight: 500;
  }
  .body :global(textarea) {
    min-height: 120px;
    resize: vertical;
  }
  .body :global(label) {
    min-width: 0;
  }
  .tools-row {
    gap: 6px;
    flex-wrap: wrap;
  }
  .tools-row button {
    font-size: 13px;
    padding: 9px;
  }
  .danger {
    margin-left: auto;
  }
  .danger:hover {
    color: #c4584e;
  }
  .buttons {
    gap: 12px;
    padding: 12px 20px;
    border-top: 1px solid var(--stroke);
    justify-content: flex-end;
  }
  .relative,
  .excerpt {
    justify-content: flex-start;
    gap: 12px;
    text-align: left;
    padding: 6px;
  }
  .relative span,
  .excerpt span {
    flex: 1;
  }
  .relative:disabled {
    opacity: 1;
    cursor: default;
  }
  .excerpt {
    background: var(--page);
    padding: 10px;
  }
  .excerpt span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .more {
    color: var(--accent);
    justify-self: start;
    padding: 5px;
  }
  .timeline {
    margin: 0 0 0 6px;
    line-height: 1.55;
  }
  .timeline small {
    font-weight: 700;
  }
  p {
    margin: 4px 0;
  }
  .drop {
    position: relative;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 10px;
    padding: 24px;
    text-align: center;
    border: 2px dashed var(--stroke);
    border-radius: 14px;
    color: var(--accent);
  }
  .drop:hover,
  .drop:focus-within {
    background: var(--tint);
    border-color: var(--accent);
  }
  .drop input {
    cursor: pointer;
    position: absolute;
    inset: 0;
    height: 100%;
    opacity: 0;
  }
  .file {
    margin-right: auto;
    min-width: 0;
  }
  @media (max-width: 680px) {
    .identity {
      gap: 7px;
      padding: 12px;
    }
    .identity :global(.avatar) {
      width: 42px;
      height: 42px;
      font-size: 15px;
    }
    .tabs {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0;
      padding: 0 5px;
    }
    .tabs button {
      padding: 8px 1px;
      font-size: 12px;
      gap: 3px;
      border-width: 2px;
    }
    .tabs button[aria-pressed="true"] {
      background: var(--tint);
    }
    .tabs :global(svg) {
      width: 16px;
    }
    .modify,
    .close {
      padding: 9px;
    }
    .modify span {
      display: none;
    }
    .body {
      padding: 9px;
      gap: 10px;
    }
    .body :global(.block) {
      padding: 14px;
      gap: 12px;
    }
    .buttons {
      padding: 9px 14px;
    }
  }
  @media (max-width: 460px) {
    .body :global(.pair) {
      grid-template-columns: minmax(0, 1fr);
    }
    .tabs :global(svg) {
      display: none;
    }
    .identity :global(.avatar) {
      display: none;
    }
  }
</style>
