<script lang="ts">
  import {
    type Profile,
    options,
    eventNames,
    value,
    factName,
    textNotes,
    setValue,
    labelDate,
  } from "./facts";
  import { first, node } from "./gedcom";
  import { full, type RecordNode as N, type Tree } from "./tree";
  import { Plus, Trash2 } from "@lucide/svelte";
  let {
    form = $bindable(),
    tree,
    tab,
    job = $bindable(),
    note = $bindable(),
  }: {
    form: Profile;
    tree: Tree;
    tab: string;
    job?: string;
    note: string;
  } = $props();
  let kind = $state("CHR"),
    which = $state(0);
  function add(rec: N, code: string) {
    const [tag, type] = code.split(":");
    rec.children.push(node(tag, "", type ? [node("TYPE", type)] : []));
  }
  function remove(rec: N, n: N) {
    if (n.tag === "OCCU" && first(rec, "OCCU") === n)
      job = rec.children.filter((c) => c.tag === "OCCU")[1]?.value || "";
    rec.children = rec.children.filter((c) => c !== n);
  }
  function vitalNote(tag: string) {
    let event = first(form.rec, tag);
    if (!event) {
      event = node(tag);
      form.rec.children.push(event);
    }
    event.children.push(node("NOTE"));
  }
  function extraNote() {
    if (!textNotes(form.rec).length) form.rec.children.push(node("NOTE", note));
    form.rec.children.push(node("NOTE"));
  }
</script>

{#snippet notes(rec: N, primary = false)}
  {#each textNotes(rec).slice(primary ? 1 : 0) as n (n)}
    <div class="row">
      <label>
        Дополнительная заметка<textarea bind:value={n.value}></textarea>
      </label>
      <button
        type="button"
        title="Убрать заметку"
        onclick={() => remove(rec, n)}
      >
        <Trash2 />
      </button>
    </div>
  {/each}
  <button
    class="border"
    type="button"
    onclick={() => (primary ? extraNote() : rec.children.push(node("NOTE")))}
  >
    <Plus />Добавить заметку
  </button>
{/snippet}
{#snippet editor(rec: N, n: N)}
  <div class="fact">
    <div class="row">
      <b>{factName(n)}</b><button
        type="button"
        title="Убрать событие"
        onclick={() => remove(rec, n)}
      >
        <Trash2 />
      </button>
    </div>
    {#if ["EVEN", "FACT", "EDUC"].includes(n.tag)}<label>
        Вид события<input
          value={value(n, "TYPE") ? factName(n) : ""}
          onchange={(e) => setValue(n, "TYPE", e.currentTarget.value)}
        />
      </label>{/if}
    {#if !["CHR", "BAPM", "BURI", "CREM", "MARR", "DIV", "RESI", "ADOP", "EMIG", "IMMI", "NATU", "RETI", "GRAD"].includes(n.tag)}
      <label>
        Сведения<input
          value={n.value}
          oninput={(e) => {
            n.value = e.currentTarget.value;
            if (n.tag === "OCCU" && first(rec, "OCCU") === n) job = n.value;
          }}
        />
      </label>{/if}
    <div class="pair">
      <label>
        Дата<input
          placeholder="ДД.ММ.ГГГГ или год"
          value={labelDate(n)}
          onchange={(e) => setValue(n, "DATE", e.currentTarget.value)}
        />
      </label>
      <label>
        Место<input
          value={value(n, "PLAC")}
          onchange={(e) => setValue(n, "PLAC", e.currentTarget.value)}
        />
      </label>
    </div>
    {@render notes(n)}
  </div>
{/snippet}
{#if tab === "Заметки"}
  <label>Основная заметка<textarea bind:value={note}></textarea></label>
  {@render notes(form.rec, true)}
  <details>
    <summary>Заметки к рождению и смерти</summary>
    {#each ["BIRT", "DEAT"] as tag}
      <div class="stack">
        <b>{eventNames[tag]}</b>
        {#if first(form.rec, tag)}{@render notes(first(form.rec, tag)!)}
        {:else}<button
            type="button"
            class="border"
            onclick={() => vitalNote(tag)}
          >
            <Plus />Добавить заметку
          </button>{/if}
      </div>
    {/each}
  </details>
{:else}
  <small>
    Даты можно указать приблизительно или периодом, например «Около 1950» или «С
    1979 по 1985».
  </small>
  {#each form.rec.children.filter((n) => Object.hasOwn(eventNames, n.tag) && !["BIRT", "DEAT", "RELI"].includes(n.tag)) as n (n)}
    {@render editor(form.rec, n)}
  {/each}
  {#each form.family as f}
    {#each f.rec.children.filter( (n) => Object.hasOwn(eventNames, n.tag) ) as n (n)}
      {@render editor(f.rec, n)}
    {/each}
  {/each}
  <div class="stack">
    <label>
      Событие<select bind:value={kind}>
        {#each Object.entries(options) as [key, title]}<option value={key}>
            {title}
          </option>{/each}
        {#if form.family.length}<option value="MARR">Брак</option><option
            value="DIV"
          >
            Развод
          </option>{/if}
      </select>
    </label>
    {#if ["MARR", "DIV"].includes(kind)}
      <label>
        Семья<select bind:value={which}>
          {#each form.family as item, i}<option value={i}>
              {tree.families[item.i].parents
                .map((id) => full(tree.people.find((p) => p.id === id)!))
                .join(" · ")}
            </option>{/each}
        </select>
      </label>
    {/if}
    <button
      type="button"
      class="border"
      onclick={() =>
        add(
          ["MARR", "DIV"].includes(kind) ? form.family[which].rec : form.rec,
          kind,
        )}
    >
      <Plus />Добавить событие
    </button>
  </div>
{/if}

<style>
  .fact,
  .stack {
    display: grid;
    gap: 10px;
    margin-top: 12px;
  }
  .fact {
    padding: 12px;
    border: 1px solid var(--stroke);
    border-radius: 12px;
    background: var(--page);
  }
  .row label {
    flex: 1;
  }
  summary {
    font-weight: 700;
    cursor: pointer;
    color: var(--accent);
  }
</style>
