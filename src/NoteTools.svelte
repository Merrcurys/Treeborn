<script lang="ts">
  import { type RecordNode as N } from "./tree";
  import { value, drop } from "./facts";
  import { languageCode, node, patch } from "./gedcom";
  let { record, editing }: { record: N; editing: boolean } = $props();
  const types = [
    "Биография",
    "Воспоминания",
    "Исследование",
    "Задача",
    "Комментарий",
  ];
  const translations = $derived(
    record.children.filter((n) => n.tag === "TRAN"),
  );
</script>

{#if editing}
  <div class="pair">
    <label>
      Заголовок<input
        value={value(record, "_TITLE")}
        oninput={(e) => patch(record, "_TITLE", e.currentTarget.value)}
      />
    </label>
    <label>
      Категория<select
        value={value(record, "_CATEGORY")}
        onchange={(e) => patch(record, "_CATEGORY", e.currentTarget.value)}
      >
        <option value="">Без категории</option>{#each types as t}<option>
            {t}
          </option>{/each}
      </select>
    </label>
  </div>
  <details class="fold">
    <summary>Оформление и переводы</summary>
    <div class="stacked">
      <label>
        Язык заметки<input
          placeholder="ru"
          value={value(record, "LANG")}
          onchange={(e) =>
            patch(record, "LANG", languageCode(e.currentTarget.value))}
        />
      </label>
      <div class="inline-fields">
        <label>
          Начертание<select
            value={value(record, "_STYLE")}
            onchange={(e) => patch(record, "_STYLE", e.currentTarget.value)}
          >
            <option value="">Обычный текст</option><option value="bold">
              Жирный
            </option><option value="italic">Курсив</option><option
              value="quote"
            >
              Цитата
            </option>
          </select>
        </label>
        <button
          type="button"
          class="border"
          onclick={() =>
            record.children.push(node("TRAN", "", [node("LANG", "English")]))}
        >
          Добавить перевод
        </button>
      </div>
      {#each translations as t (t)}
        <label>
          Язык перевода<input
            value={value(t, "LANG")}
            onchange={(e) =>
              patch(t, "LANG", languageCode(e.currentTarget.value))}
          />
        </label>
        <label>Перевод<textarea bind:value={t.value}></textarea></label>
        <button type="button" class="remove" onclick={() => drop(record, t)}>
          Удалить перевод
        </button>
      {/each}
    </div>
  </details>
{:else}
  <small>{value(record, "_CATEGORY")} {value(record, "LANG")}</small>
  {#if value(record, "_TITLE")}<b>{value(record, "_TITLE")}</b>{/if}
  <p
    class={{
      bold: value(record, "_STYLE") === "bold",
      italic: value(record, "_STYLE") === "italic",
      quote: value(record, "_STYLE") === "quote",
    }}
  >
    {record.value}
  </p>
  {#each translations as t}<small>{value(t, "LANG")}</small>
    <p>{t.value}</p>{/each}
{/if}

<style>
  p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin: 4px 0;
  }
  .italic {
    font-style: italic;
  }
  .bold {
    font-weight: 800;
  }
  .quote {
    border-left: 3px solid var(--accent);
    padding-left: 12px;
  }
</style>
