<script lang="ts">
  import { onMount, tick, type Snippet } from "svelte";
  import { ChevronDown, ChevronRight, X } from "@lucide/svelte";
  import { parentsOf } from "./relatives";
  import type { Tree, Person } from "./tree";

  let {
    tree,
    person,
    title,
    group,
    avatar,
    choose,
    cancel,
  }: {
    tree: Tree;
    person: Person;
    title: string;
    group: string;
    avatar: Snippet<[Person]>;
    choose: (relation: string, sex: string) => void;
    cancel: () => void;
  } = $props();
  let dialog: HTMLDialogElement;
  let more = $state(false);
  onMount(() => dialog.showModal());

  function options() {
    const items: {
      label: string;
      relation: string;
      sex: string;
      extra: boolean;
    }[] = [];
    function add(label: string, relation: string, sex: string, extra = false) {
      items.push({ label, relation, sex, extra });
    }
    if (!group || group === "Родитель") {
      for (const adopted of [false, true]) {
        const parents = parentsOf(tree, person, adopted);
        if (parents.length >= 2) continue;
        const rel = adopted ? "Приёмный родитель" : "Родитель";
        if (!parents.some((p) => p.sex === "M"))
          add(adopted ? "Приёмный отец" : "Отец", rel, "M", adopted);
        if (!parents.some((p) => p.sex === "F"))
          add(adopted ? "Приёмная мать" : "Мать", rel, "F", adopted);
      }
    }
    if (!group || group === "Брат или сестра") {
      add("Сестра", "Брат или сестра", "F");
      add("Брат", "Брат или сестра", "M");
    }
    if (!group || group === "Ребёнок") {
      add("Сын", "Ребёнок", "M");
      add("Дочь", "Ребёнок", "F");
      add("Приёмный сын", "Приёмный ребёнок", "M", true);
      add("Приёмная дочь", "Приёмный ребёнок", "F", true);
    }
    if (!group || group === "Супруги") {
      add("Жена или партнёрша", "Супруги", "F", person.sex === "F");
      add("Муж или партнёр", "Супруги", "M", person.sex === "M");
    }
    return items;
  }
  const choices = $derived(options());
  const main = $derived(choices.filter((choice) => !choice.extra));
  const extra = $derived(choices.filter((choice) => choice.extra));
  async function toggleMore() {
    more = !more;
    await tick();
    const first =
      dialog.querySelectorAll<HTMLButtonElement>(".list button")[
        more ? main.length : 0
      ];
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "start" });
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="relative-heading"
  oncancel={(event) => {
    event.preventDefault();
    cancel();
  }}
>
  <div class="top">
    {@render avatar(person)}
    <div>
      <h2 id="relative-heading">Добавить родственника</h2>
      <div class="who">{title}</div>
    </div>
    <button aria-label="Закрыть" onclick={cancel}><X /></button>
  </div>
  <div class="choices">
    <p>Кого добавить в семью?</p>
    <div class="list">
      {#each more ? [...main, ...extra] : main as item (item.label)}
        <button onclick={() => choose(item.relation, item.sex)}>
          {item.label}<ChevronRight size={16} />
        </button>
      {/each}
    </div>
    {#if extra.length}
      <button class="more" aria-expanded={more} onclick={toggleMore}>
        {more ? "Свернуть" : "Ещё"}<ChevronDown />
      </button>
    {/if}
  </div>
  <div class="bottom">
    <button class="border" onclick={cancel}>Отмена</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(485px, 94vw);
    max-height: 92dvh;
    padding: 0;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--stroke);
    border-radius: 20px;
    box-shadow: 0 18px 64px #0e201f30;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog::backdrop {
    background: #142b2359;
    backdrop-filter: blur(4px);
  }
  .top,
  .bottom {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 18px 20px;
  }
  .top {
    border-bottom: 1px solid var(--stroke);
    overflow-wrap: anywhere;
  }
  .top button {
    margin-left: auto;
    padding: 7px;
  }
  h2 {
    font-size: 22px;
  }
  .who {
    color: var(--accent);
    margin-top: 4px;
    font-weight: 650;
    max-height: 4em;
    overflow: auto;
  }
  .choices {
    padding: 16px 20px;
    overflow: auto;
  }
  .choices p {
    margin: 0;
  }
  .list {
    margin-top: 12px;
    border: 1px solid var(--stroke);
    border-radius: 12px;
    overflow: hidden;
  }
  .list button {
    width: 100%;
    justify-content: space-between;
    padding: 12px 14px;
    border-radius: 0;
    font-size: 15px;
  }
  .list button + button {
    border-top: 1px solid var(--stroke);
  }
  .list button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .list :global(svg) {
    opacity: 0.6;
  }
  .more {
    margin-top: 6px;
    color: var(--accent);
  }
  .more[aria-expanded="true"] :global(svg) {
    transform: rotate(180deg);
  }
  .bottom {
    border-top: 1px solid var(--stroke);
    justify-content: flex-end;
    padding-block: 12px;
  }
  @media (max-width: 460px), (max-height: 540px) {
    .top,
    .choices,
    .bottom {
      padding: 10px 12px;
      gap: 8px;
    }
    h2 {
      font-size: 18px;
    }
  }
</style>
