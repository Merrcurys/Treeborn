<script lang="ts">
  import { localDate } from "./dates";
  import { type Tree, full } from "./tree";
  import { summary, sourceVersion } from "./gedcom";
  import { merge, candidates } from "./merge";
  let {
    tree,
    incoming,
    missing,
    accept,
    backup,
    restore = false,
    busy,
  }: {
    tree: Tree;
    incoming: Tree;
    missing: number;
    accept: (t: Tree) => void;
    backup: () => void;
    restore: boolean;
    busy: boolean;
  } = $props();
  let matches = $derived(candidates(tree, incoming));
  let choices = $state<Record<string, string>>({});
  let joining = $state(false);
  let stats = $derived(summary(incoming));
  let selected = $derived(Object.values(choices).filter(Boolean));
  let conflict = $derived(new Set(selected).size !== selected.length);
  let result = $derived(
    joining && !conflict ? merge(tree, incoming, choices) : incoming,
  );
  let totals = $derived(summary(result));
</script>

<h3>{incoming.title}</h3>
{#if incoming.header}<small>
    GEDCOM {sourceVersion(incoming)} · Неизвестные поля сохраняются вместе с записями.
  </small>{/if}
<table>
  <thead>
    <tr>
      <th>Данные</th><th>В файле</th>{#if joining}<th>
          После объединения
        </th>{/if}
    </tr>
  </thead>
  <tbody>
    {#each Object.entries(stats) as [key, value]}<tr>
        <td>{key}</td><td>{value}</td>{#if joining}<td>
            {conflict ? "—" : totals[key as keyof typeof totals]}
          </td>{/if}
      </tr>{/each}
  </tbody>
</table>
{#if missing}<p class="warning">
    Не найдено файлов по ссылкам · {missing}. Выберите GEDCOM и вложения
    одновременно либо упакуйте их в ZIP с сохранением путей. Ссылки останутся в
    дереве.
  </p>{/if}
<p>
  Перед изменением текущее дерево и вложения сохранятся локально. Новая копия
  заменит предыдущую.
</p>
{#if !restore}
  <button class="border" disabled={busy} onclick={backup}>
    Сначала сохранить текущее в ZIP
  </button>
  <label class="toggle">
    <input type="checkbox" bind:checked={joining} />Объединить с текущим деревом
  </label>
  {#if joining}
    <p>
      Совпадения по имени и фамилии · {matches.length}. По умолчанию каждый
      человек добавляется отдельно. У выбранных совпадений основные поля
      остаются из текущего дерева. Дополнительные записи и вложения сохраняются.
    </p>
    {#each matches as match}
      <label>
        {full(match.p)}{#if match.p.born}
          · {localDate(match.p.born, match.p.birthText)}{/if} · {match.p.id}
        <select bind:value={choices[match.p.id]}>
          <option value="">Добавить отдельно</option>
          {#each match.matches as other}
            <option value={other.id}>
              Объединить · {full(other)}{#if other.born}
                · {localDate(other.born, other.birthText)}{/if} · {other.id}
            </option>
          {/each}
        </select>
      </label>
    {/each}
    {#if conflict}<p class="warning">
        Одна карточка выбрана несколько раз.
      </p>{/if}
  {/if}
{/if}
<button
  class="primary"
  disabled={busy || (joining && conflict)}
  onclick={() => accept(result)}
>
  {busy
    ? "Сохранение…"
    : restore
      ? "Восстановить копию"
      : joining
        ? "Объединить деревья"
        : "Заменить дерево"}
</button>

<style>
  table {
    border-collapse: collapse;
    width: 100%;
    margin: 14px 0;
    font-variant-numeric: tabular-nums;
  }
  td,
  th {
    padding: 5px 8px;
    text-align: right;
    border-bottom: 1px solid var(--stroke);
  }
  td:first-child,
  th:first-child {
    text-align: left;
  }
  label {
    display: block;
    margin: 15px 0;
  }
  .warning {
    border-left: 3px solid #ca8739;
    padding: 8px;
    background: var(--page);
  }
</style>
