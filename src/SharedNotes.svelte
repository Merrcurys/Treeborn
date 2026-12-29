<script lang="ts">
  import { type Person, type Tree, full } from "./tree";
  import { createRecord, drop, value, type Profile } from "./facts";
  import { node } from "./gedcom";
  import NoteTools from "./NoteTools.svelte";
  import { NotebookPen, Plus } from "@lucide/svelte";
  let {
    form = $bindable(),
    tree,
    draft,
  }: { form: Profile; tree: Tree; draft: Person } = $props();
  const shared = $derived(form.library.filter((n) => n.tag === "NOTE" && n.id));
  let id = $state("");

  function link(ref: string) {
    if (!form.rec.children.some((n) => n.tag === "NOTE" && n.value === ref))
      form.rec.children.push(node("NOTE", ref));
    id = "";
  }
</script>

<div class="block">
  <h3><NotebookPen />Общие заметки</h3>
  <small>
    Правки текста будут видны у всех связанных людей. Отвязка убирает заметку
    только из этой карточки.
  </small>
  <div class="inline-fields">
    {#if shared.length}
      <label>
        Заметка из дерева<select bind:value={id}>
          <option value="">Выберите заметку</option>{#each shared as n}<option
              value={n.id}
            >
              {value(n, "_TITLE") || n.value.slice(0, 55) || "Без заголовка"}
            </option>{/each}
        </select>
      </label>
      <button
        type="button"
        class="border"
        disabled={!id}
        onclick={() => link(id)}
      >
        Привязать
      </button>
    {/if}
    <button
      type="button"
      class="border"
      onclick={() => link(createRecord(form, "NOTE"))}
    >
      <Plus />Создать общую заметку
    </button>
  </div>
  {#each form.rec.children.filter((c) => c.tag === "NOTE") as linkNode (linkNode)}
    {const record = $derived(shared.find((n) => n.id === linkNode.value))}
    {#if record}
      <div class="stacked">
        <NoteTools {record} editing />
        <label>
          Общая заметка<textarea bind:value={record.value}></textarea>
        </label>
        <details class="fold">
          <summary>Связать с другими людьми</summary>
          <div class="people-list">
            {#each tree.people.filter((p) => p.id !== draft.id) as p}
              {const linked = $derived(
                p.record?.children.some(
                  (c) => c.tag === "NOTE" && c.value === linkNode.value,
                ),
              )}
              <label class="unknown">
                <input
                  type="checkbox"
                  disabled={linked}
                  checked={linked ||
                    form.shared.get(linkNode.value)?.includes(p.id)}
                  onchange={(e) => {
                    const next = (form.shared.get(linkNode.value) ?? []).filter(
                      (id) => id !== p.id,
                    );
                    if (e.currentTarget.checked) next.push(p.id);
                    form.shared = new Map(form.shared).set(
                      linkNode.value,
                      next,
                    );
                  }}
                />{full(p) || "Без имени"}
              </label>
            {/each}
          </div>
        </details>
        <button
          class="remove"
          type="button"
          onclick={() => {
            drop(form.rec, linkNode);
            form.shared.delete(linkNode.value);
          }}
        >
          Отвязать от карточки
        </button>
      </div>
    {/if}
  {/each}
</div>

<style>
  .people-list {
    max-height: 200px;
    overflow: auto;
    display: grid;
    gap: 10px;
    margin-top: 12px;
  }
</style>
