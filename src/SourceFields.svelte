<script lang="ts">
  import { type RecordNode as N } from "./tree";
  import { first, node, patch } from "./gedcom";
  import { createRecord, ensure, drop, value, type Profile } from "./facts";
  import { Plus, BookOpen } from "@lucide/svelte";
  let {
    form,
    record,
    library = false,
    editing = true,
  }: {
    form: Profile;
    record: N;
    library?: boolean;
    editing?: boolean;
  } = $props();
  const sources = $derived(
    form.library.filter((n) => n.tag === "SOUR" && n.id),
  );
  let selected = $state("");
  let active = $state("");
  const title = (n: N) => value(n, "TITL") || n.value || "Без названия";
  function link(id: string) {
    if (!record.children.some((c) => c.tag === "SOUR" && c.value === id))
      record.children.push(node("SOUR", id));
    selected = "";
  }
  const fields = [
    ["TITL", "Название источника"],
    ["AUTH", "Автор"],
    ["PUBL", "Издание"],
    ["_ARCHIVE", "Архив"],
    ["_FUND", "Фонд"],
    ["_INVENTORY", "Опись"],
    ["_CASE", "Дело"],
    ["_SHEET", "Лист"],
    ["_URL", "Ссылка"],
  ];
</script>

{#if editing}
  <div class="inline-fields">
    {#if sources.length}
      <label>
        {library ? "Источник из дерева" : "Источник события"}<select
          aria-label={library ? "Источник из дерева" : "Источник события"}
          bind:value={selected}
        >
          <option value="">Выберите источник</option>{#each sources as s}<option
              value={s.id}
            >
              {title(s)}
            </option>{/each}
        </select>
      </label>
      <button
        type="button"
        class="border"
        disabled={!selected ||
          record.children.some((n) => n.tag === "SOUR" && n.value === selected)}
        onclick={() => link(selected)}
      >
        <Plus />Добавить ссылку
      </button>
    {/if}
    {#if library}<button
        type="button"
        class="primary"
        onclick={() => {
          active = createRecord(form, "SOUR");
          link(active);
        }}
      >
        <Plus />Создать источник
      </button>{/if}
  </div>
{/if}
{#each record.children.filter((c) => c.tag === "SOUR") as citation (citation)}
  {const source = $derived(sources.find((n) => n.id === citation.value))}
  <details class="fold" open={!!active && citation.value === active}>
    <summary>
      {source ? title(source) : citation.value}
      {value(citation, "PAGE")}
    </summary>
    <div class="stacked">
      {#if editing}
        <div class="pair">
          <label>
            Страница или лист<input
              value={value(citation, "PAGE")}
              oninput={(e) => patch(citation, "PAGE", e.currentTarget.value)}
            />
          </label>
          <label>
            Достоверность<select
              value={value(citation, "QUAY")}
              onchange={(e) => patch(citation, "QUAY", e.currentTarget.value)}
            >
              <option value="">
                Не оценена
              </option>{#each ["Ненадёжные сведения", "Сомнительные сведения", "Косвенные данные", "Прямое подтверждение"] as t, i}<option
                  value={String(i)}
                >
                  {t}
                </option>{/each}
            </select>
          </label>
        </div>
        <label>
          Расшифровка цитаты<textarea
            value={value(first(citation, "DATA"), "TEXT")}
            oninput={(e) =>
              patch(ensure(citation, "DATA"), "TEXT", e.currentTarget.value)}
          ></textarea>
        </label>
        <button
          class="remove"
          type="button"
          onclick={() => drop(record, citation)}
        >
          Убрать ссылку
        </button>
      {:else}
        {#if source}<small>
            {value(source, "AUTH")}
            {value(source, "PUBL")}
          </small>{/if}
        {#if value(citation, "QUAY")}<small>
            Достоверность · {value(citation, "QUAY")} из 3
          </small>{/if}
        {value(first(citation, "DATA"), "TEXT")}
      {/if}
    </div>
  </details>
{/each}
{#if library}
  <h3><BookOpen />Библиотека дерева · {sources.length}</h3>
  {#if editing}<small>
      Изменения источника видны во всех связанных карточках. Новый источник
      сразу привязывается к этой карточке.
    </small>{/if}
  {#each sources as s (s.id)}
    <details class="fold" open={s.id === active}>
      <summary>{title(s)}</summary>
      <div class="stacked">
        <div class="pair">
          {#each fields as [tag, label]}
            {#if editing}<label>
                {label}<input
                  value={value(s, tag)}
                  oninput={(e) => patch(s, tag, e.currentTarget.value)}
                />
              </label>
            {:else if value(s, tag)}<div>
                <small>{label}</small>{value(s, tag)}
              </div>{/if}
          {/each}
        </div>
        {#if editing}<label>
            Расшифровка документа<textarea
              value={value(s, "TEXT")}
              oninput={(e) => patch(s, "TEXT", e.currentTarget.value)}
            ></textarea>
          </label>
        {:else if value(s, "TEXT")}<p>{value(s, "TEXT")}</p>{/if}
      </div>
    </details>
  {:else}<small>Источников пока нет.</small>{/each}
{/if}
