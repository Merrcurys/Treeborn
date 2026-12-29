<script lang="ts">
  import { onMount } from "svelte";
  import { Check, FileText, Search, X } from "@lucide/svelte";
  import { photo, type Person, type MediaInfo } from "./tree";
  import { life } from "./view";
  import type { FileEdit } from "./media";

  let {
    initial,
    people,
    title,
    url,
    apply,
    close,
    locked,
    adding = false,
    allowEmpty = false,
  }: {
    initial: FileEdit;
    people: Person[];
    title: (p: Person) => string;
    url: (f: File) => string;
    apply: (result: FileEdit) => void;
    close: () => void;
    locked?: Person;
    adding?: boolean;
    allowEmpty?: boolean;
  } = $props();

  let info = $state<MediaInfo>({ date: "", place: "", faces: [] });
  let chosen = $state("");
  const names = $derived(
    new Map(
      [...people, ...(locked ? [locked] : [])].map((p) => [
        p.id,
        title(p) || "Без имени",
      ]),
    ),
  );
  function mark(e: MouseEvent) {
    if (!chosen || !ids.includes(chosen)) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.detail ? (e.clientX - rect.left) / rect.width : 0.5;
    const y = e.detail ? (e.clientY - rect.top) / rect.height : 0.5;
    info.faces = [
      ...info.faces.filter((f) => f.person !== chosen),
      {
        person: chosen,
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y)),
      },
    ];
  }
  let dialog: HTMLDialogElement;
  let ids = $state<string[]>([]),
    isDocument = $state(false),
    query = $state("");
  let file = $derived(initial.item.file);
  let name = $state(""),
    note = $state("");
  const extension = $derived(file.name.match(/^.+(\.[^.]+)$/)?.[1] ?? "");
  const fullName = $derived(
    name.trim() +
      (name.trim().toLowerCase().endsWith(extension.toLowerCase())
        ? ""
        : extension),
  );
  const invalid = $derived(
    !name.trim() || /^[.]+$|[\\/:*?"<>|\x00-\x1f]/.test(name),
  );
  let options = $derived.by(() => {
    const term = query.toLowerCase().trim();
    return people
      .filter(
        (p) =>
          p.id !== locked?.id &&
          [title(p), p.maiden, life(p)].join(" ").toLowerCase().includes(term),
      )
      .sort((a, b) => title(a).localeCompare(title(b), "ru"));
  });
  const selected = $derived(
    people.filter((p) => ids.includes(p.id) && p.id !== locked?.id),
  );
  onMount(() => {
    if (initial.item.info)
      info = structuredClone($state.snapshot(initial.item.info));
    name = file.name.slice(0, file.name.length - extension.length);
    note = initial.item.note ?? "";
    ids = [...initial.ids];
    isDocument = initial.item.document;
    dialog.showModal();
  });
  function submit() {
    if (invalid) return;
    const renamed =
      fullName === file.name
        ? file
        : new File([file], fullName, {
            type: file.type,
            lastModified: file.lastModified,
          });
    apply({
      item: {
        ...initial.item,
        file: renamed,
        note: note.trim() || undefined,
        document: isDocument,
        info:
          info.date || info.place || info.faces.length
            ? {
                ...info,
                faces: info.faces.filter((f) => ids.includes(f.person)),
              }
            : undefined,
      },
      ids: [...ids],
    });
  }
</script>

<dialog
  bind:this={dialog}
  aria-label="Свойства файла"
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
>
  <div class="row">
    <h2>{adding ? "Добавить файл" : "Свойства файла"}</h2>
    <button type="button" aria-label="Закрыть свойства" onclick={close}>
      <X />
    </button>
  </div>
  <div class="description">
    {#if photo(file)}<img src={url(file)} alt="" />{:else}<FileText />{/if}
    <div>
      <strong>{file.name}</strong>
      {#if photo(file)}
        <label>
          <input type="checkbox" bind:checked={isDocument} />Документ
        </label>
        <small>
          {isDocument ? "В разделе «Документы»" : "В разделе «Фотографии»"} у всех
          отмеченных людей
        </small>
      {:else}<small>Документ</small>{/if}
    </div>
  </div>
  <label class="metadata">
    Название файла<input bind:value={name} aria-invalid={invalid} />
  </label>
  {#if invalid}<small>
      Укажите название без специальных символов.
    </small>{:else if extension}<small>
      Расширение {extension} сохранится
    </small>{/if}
  <label class="metadata">
    Описание<textarea
      rows="2"
      bind:value={note}
      placeholder="Примечание к файлу"></textarea>
  </label>
  <div class="pair">
    <label class="metadata">
      Дата создания<input
        placeholder="ДД.ММ.ГГГГ или год"
        bind:value={info.date}
      />
    </label>
    <label class="metadata">
      Место создания<input bind:value={info.place} />
    </label>
  </div>
  {#if photo(file)}
    <details>
      <summary>
        Отметить лица · {info.faces.filter((f) => ids.includes(f.person))
          .length}
      </summary>
      <label class="metadata">
        Кого отметить<select bind:value={chosen}>
          <option value="">Выберите человека</option>{#each ids as id}<option
              value={id}
            >
              {names.get(id)}
            </option>{/each}
        </select>
      </label>
      <small>
        Выберите связанного человека и нажмите на его лицо. Повторный щелчок
        переместит отметку.
      </small>
      <button
        class="faces"
        type="button"
        aria-label="Отметить лицо на фотографии"
        onclick={mark}
      >
        <img src={url(file)} alt="" />
        {#each info.faces.filter((f) => ids.includes(f.person)) as f}
          <span
            style:left={f.x * 100 + "%"}
            style:top={f.y * 100 + "%"}
            title={names.get(f.person)}
          ></span>
        {/each}
      </button>
      {#each info.faces.filter((f) => ids.includes(f.person)) as f}
        <button
          type="button"
          onclick={() => (info.faces = info.faces.filter((v) => v !== f))}
        >
          {names.get(f.person)}
          <X size={14} />
        </button>
      {/each}
    </details>
  {/if}
  <strong>Связанные люди · {ids.length}</strong>
  <div class="selected-people">
    {#if locked}<span>{title(locked) || "Текущая карточка"}</span>{/if}
    {#each selected as p}
      <button
        type="button"
        title={"Убрать связь · " + title(p)}
        onclick={() => (ids = ids.filter((id) => id !== p.id))}
      >
        {title(p)}<X size={14} />
      </button>
    {/each}
  </div>
  <div class="search">
    <Search /><input
      type="search"
      aria-label="Найти родственника"
      placeholder="Имя, фамилия или год"
      bind:value={query}
    />
  </div>
  <div class="options">
    {#each options as p (p.id)}
      <label>
        <input
          type="checkbox"
          checked={ids.includes(p.id)}
          onchange={(e) => {
            ids = e.currentTarget.checked
              ? [...ids, p.id]
              : ids.filter((id) => id !== p.id);
          }}
        />
        <span>{title(p)}<small>{life(p)}</small></span>
      </label>
    {:else}<small>Нет подходящих родственников</small>{/each}
  </div>
  {#if !ids.length && !allowEmpty}<small>
      Отметьте хотя бы одного человека.
    </small>{/if}
  <div class="row">
    <button type="button" onclick={close}>Отмена</button>
    <button
      type="button"
      class="primary"
      disabled={invalid || (!ids.length && !allowEmpty)}
      onclick={submit}
    >
      <Check />{adding ? "Добавить" : "Применить"}
    </button>
  </div>
</dialog>

<style>
  details {
    padding: 10px 0;
    margin-bottom: 12px;
    color: var(--accent);
  }
  summary {
    cursor: pointer;
    font-weight: 700;
  }
  .faces {
    width: 100%;
    display: block;
    position: relative;
    padding: 0;
    cursor: crosshair;
    overflow: hidden;
  }
  .faces img {
    display: block;
    width: 100%;
    height: auto;
  }
  .faces span {
    position: absolute;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid white;
    box-shadow: 0 0 0 2px var(--green);
    transform: translate(-50%, -50%);
  }

  dialog {
    width: min(490px, 94vw);
    max-height: 92dvh;
    background: var(--surface);
    color: inherit;
    border: 1px solid var(--stroke);
    border-radius: 20px;
    padding: 20px;
    box-shadow: 0 12px 50px #12292330;
    overflow-wrap: anywhere;
  }
  dialog::backdrop {
    background: #10282080;
    backdrop-filter: blur(4px);
  }
  h2 {
    font-family: inherit;
    font-weight: 700;
    font-size: 19px;
  }
  .description,
  .search,
  label {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .description {
    background: var(--page);
    border-radius: 14px;
    padding: 12px;
    margin: 12px 0 18px;
  }
  .description img {
    width: 78px;
    height: 78px;
    object-fit: contain;
    flex: none;
    border-radius: 8px;
  }
  label {
    padding: 7px 0;
    cursor: pointer;
    font-size: 14px;
  }
  input[type="checkbox"] {
    width: 18px;
    height: 18px;
    flex: none;
    margin: 0;
    accent-color: var(--green);
  }
  .metadata {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
    cursor: default;
  }
  .metadata textarea {
    min-height: 60px;
  }
  .options {
    height: min(220px, 32dvh);
    overflow: auto;
    margin: 8px 0 14px;
  }
  .options label {
    padding: 8px;
    border-radius: 9px;
  }
  .options label:hover {
    background: var(--page);
  }
  .selected-people {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 8px 0 14px;
    max-height: 90px;
    overflow: auto;
  }
  .selected-people :is(span, button) {
    font-size: 13px;
    font-weight: 600;
    background: var(--tint);
    color: var(--accent);
    border-radius: 16px;
    padding: 5px 9px;
  }
  .selected-people :global(svg) {
    height: 14px;
    width: 14px;
  }
  .search {
    color: var(--accent);
  }
  small {
    font-size: 12px;
  }
</style>
