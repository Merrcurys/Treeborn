<script lang="ts">
  import {
    type Profile,
    options,
    attributes,
    factOptions,
    familyOptions,
    ensure,
    eventNames,
    value,
    factName,
    textNotes,
    setValue,
    labelDate,
  } from "./facts";
  import EventDetails from "./EventDetails.svelte";
  import NoteTools from "./NoteTools.svelte";
  import { tick } from "svelte";
  import { first, node } from "./gedcom";
  import { full, type RecordNode as N, type Person, type Tree } from "./tree";
  import { Plus, Trash2 } from "@lucide/svelte";
  let {
    form = $bindable(),
    tree,
    draft,
    editing,
    tab,
    job = $bindable(),
    note = $bindable(),
  }: {
    form: Profile;
    tree: Tree;
    draft: Person;
    editing: boolean;
    tab: string;
    job?: string;
    note: string;
  } = $props();
  const facts = $derived(tab === "Факты");
  const items = $derived(
    form.rec.children.filter(
      (n) =>
        Object.hasOwn(eventNames, n.tag) &&
        !["BIRT", "DEAT"].includes(n.tag) &&
        attributes.includes(n.tag) === facts,
    ),
  );
  let kind = $state(""),
    which = $state(0);
  let added = $state.raw<N>();
  async function add(rec: N, code: string) {
    const [tag, type] = code.split(":");
    if (tag === "RELI" && form.faith && !first(rec, tag))
      rec.children.push(node(tag, form.faith));
    rec.children.push(node(tag, "", type ? [node("TYPE", type)] : []));
    added = rec.children.at(-1);
    await tick();
    const card = document.querySelector<HTMLElement>(".sheet .fact.new-event");
    card?.scrollIntoView({ block: "nearest" });
    card?.querySelector("input")?.focus();
    added = undefined;
  }
  function remove(rec: N, n: N) {
    if (n.tag === "OCCU" && first(rec, "OCCU") === n)
      job = rec.children.filter((c) => c.tag === "OCCU")[1]?.value || "";
    if (n.tag === "RELI" && first(rec, "RELI") === n)
      form.faith = rec.children.filter((c) => c.tag === "RELI")[1]?.value || "";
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
    <NoteTools record={n} editing />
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
  <div class={["fact", { "new-event": added === n }]}>
    <div class="row">
      <b>{factName(n)}</b>{#if editing}<button
          type="button"
          title={facts ? "Убрать факт" : "Убрать событие"}
          onclick={() => remove(rec, n)}
        >
          <Trash2 />
        </button>
      {/if}
    </div>
    {#if editing}
      {#if ["EVEN", "FACT", "EDUC", "IDNO"].includes(n.tag)}<label>
          {facts ? "Вид факта" : "Вид события"}<input
            value={value(n, "TYPE") ? factName(n) : ""}
            onchange={(e) => setValue(n, "TYPE", e.currentTarget.value)}
          />
        </label>{/if}
      {#if facts || ["OCCU", "EDUC", "EVEN", "RESI"].includes(n.tag)}
        <label>
          Сведения<input
            value={n.value}
            oninput={(e) => {
              n.value = e.currentTarget.value;
              if (n.tag === "RELI" && first(rec, "RELI") === n)
                form.faith = n.value;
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
    {:else}
      {#if n.value && n.value !== "Y"}<b>{n.value}</b>{/if}
      <small>
        {[labelDate(n), value(n, "PLAC")].filter(Boolean).join(" · ")}
      </small>
      {#each textNotes(n) as record}<NoteTools
          {record}
          editing={false}
        />{/each}
    {/if}
    <EventDetails record={n} {form} {draft} {tree} {editing} />
  </div>
{/snippet}
{#if tab === "Заметки"}
  {#if textNotes(form.rec)[0]}<NoteTools
      record={textNotes(form.rec)[0]}
      editing
    />
  {:else}<button
      type="button"
      class="border"
      onclick={() => form.rec.children.push(node("NOTE", note))}
    >
      Добавить заголовок и категорию
    </button>{/if}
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
  {#if editing}
    <small>
      Даты можно указать приблизительно или периодом, например «Около 1950» или
      «С 1979 по 1985».
    </small>
    <div class="new-fact">
      <label>
        {facts ? "Факт" : "Событие"}<select
          aria-label={facts ? "Факт" : "Событие"}
          bind:value={kind}
        >
          <option value="">Выберите из списка</option>
          {#each Object.entries(facts ? factOptions : options).filter(([key]) => facts || !attributes.includes(key)) as [key, title]}<option
              value={key}
            >
              {title}
            </option>{/each}
          {#if !facts && form.family.length}{#each familyOptions as tag}<option
                value={tag}
              >
                {eventNames[tag]}
              </option>{/each}{/if}
        </select>
      </label>
      {#if familyOptions.includes(kind)}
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
        class="primary"
        disabled={!kind}
        onclick={() =>
          add(
            familyOptions.includes(kind) ? form.family[which].rec : form.rec,
            kind,
          )}
      >
        <Plus />{facts ? "Добавить факт" : "Добавить событие"}
      </button>
    </div>
  {/if}
  {#each items as n (n)}
    {@render editor(form.rec, n)}
  {:else}{#if facts}<small>
        Здесь появятся сведения о внешности, происхождении, вероисповедании и
        другие факты.
      </small>{/if}{/each}
  {#if !facts}
    {#each ["BIRT", "DEAT"] as tag}
      {const vital = $derived(first(form.rec, tag))}
      {#if vital || editing}
        <div class="stacked">
          <b>{eventNames[tag]}</b>
          {#if vital}<EventDetails
              record={vital}
              {form}
              {tree}
              {draft}
              {editing}
            />
          {:else}<button
              class="border"
              type="button"
              onclick={() => ensure(form.rec, tag)}
            >
              Добавить подробности
            </button>{/if}
        </div>
      {/if}
    {/each}
    {#each form.family as f}
      {#if f.rec.children.some((n) => Object.hasOwn(eventNames, n.tag))}
        <b>
          {tree.families[f.i].parents
            .map((id) => full(tree.people.find((p) => p.id === id)!))
            .join(" · ")}
        </b>
      {/if}
      {#each f.rec.children.filter( (n) => Object.hasOwn(eventNames, n.tag) ) as n (n)}
        {@render editor(f.rec, n)}
      {/each}
    {/each}
  {/if}
{/if}

<style>
  .new-fact {
    display: flex;
    align-items: end;
    flex-wrap: wrap;
    gap: 12px;
  }
  .new-fact label {
    flex: 1 1 200px;
  }
  .new-fact button {
    min-height: 44px;
  }
  .fact:focus-within {
    border-color: var(--accent);
  }
  .fact,
  .stack {
    display: grid;
    gap: 10px;
    margin-top: 4px;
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
