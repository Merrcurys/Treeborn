<script lang="ts">
  import { type Tree, type Person, type RecordNode as N, full } from "./tree";
  import { first, node } from "./gedcom";
  import { value, drop, type Profile } from "./facts";
  import { Plus } from "@lucide/svelte";
  let {
    form,
    record,
    tree,
    draft,
    editing = true,
  }: {
    form: Profile;
    record: N;
    tree: Tree;
    draft: Person;
    editing?: boolean;
  } = $props();
  const names = $derived(
    new Map(
      tree.people.map((p) => [
        form.personRefs.get(p.id),
        full(p) || "Без имени",
      ]),
    ),
  );
  const roles = [
    "Крёстный отец",
    "Крёстная мать",
    "Свидетель",
    "Опекун",
    "Попечитель",
    "Друг",
    "Коллега",
    "Участник",
  ];
  const uid = $props.id();
  let target = $state("");
  let role = $state("");
  function add() {
    const text = role.trim();
    const code =
      text === "Свидетель"
        ? "WITN"
        : text.startsWith("Крёстн")
          ? "GODP"
          : "OTHER";
    if (
      record.children.some(
        (n) => n.tag === "ASSO" && n.value === target && label(n) === text,
      )
    )
      return;
    record.children.push(
      node("ASSO", target, [node("ROLE", code, [node("PHRASE", text)])]),
    );
    target = role = "";
  }
  function label(n: N) {
    return (
      value(first(n, "ROLE"), "PHRASE") ||
      value(n, "RELA") ||
      (
        { GODP: "Крёстный родитель", WITN: "Свидетель" } as Record<
          string,
          string
        >
      )[value(n, "ROLE")] ||
      value(n, "ROLE") ||
      "Связь"
    );
  }
</script>

{#each record.children.filter((c) => c.tag === "ASSO") as a (a)}
  <div class="row wrap">
    <span>{names.get(a.value) || a.value} · {label(a)}</span>
    {#if editing}<button
        class="remove"
        type="button"
        onclick={() => drop(record, a)}
      >
        Убрать связь
      </button>{/if}
  </div>
{/each}
{#if editing}
  <div class="inline-fields">
    <label>
      Человек<select aria-label="Человек" bind:value={target}>
        <option value="">Выберите человека</option>
        {#each tree.people.filter((p) => p.id !== draft.id) as p}<option
            value={form.personRefs.get(p.id)}
          >
            {full(p) || "Без имени"}
            {p.born}
          </option>{/each}
      </select>
    </label>
    <label>
      Роль<input list={uid} placeholder="Например, опекун" bind:value={role} />
    </label>
    <button
      type="button"
      class="border"
      disabled={!target || !role.trim()}
      onclick={add}
    >
      <Plus />Связать
    </button>
  </div>
  <datalist id={uid}>
    {#each roles as r}<option value={r}></option>{/each}
  </datalist>
{/if}
