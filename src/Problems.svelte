<script lang="ts">
  import { ShieldAlert, RefreshCw, ChevronRight } from "@lucide/svelte";
  import { type Tree, type Person, full } from "./tree";
  import { problems } from "./problems";
  let { tree, open }: { tree: Tree; open: (p: Person) => void } = $props();
  let group = $state("Обзор"),
    rev = $state(0);
  let rows = $derived.by(() => {
    void rev;
    return problems(tree);
  });
  let visible = $derived(
    rows.filter((r) => group === "Обзор" || r.group === group),
  );
</script>

<main class="workspace">
  <div class="row wrap">
    <h2><ShieldAlert /> Проблемы · {rows.length}</h2>
    <button class="border" onclick={() => rev++}>
      <RefreshCw /> Проверить снова
    </button>
  </div>
  <p>
    Откройте карточку, чтобы проверить данные. Возможные ошибки возраста и
    совпадения имён требуют ручной проверки.
  </p>
  <div class="seg">
    {#each ["Обзор", "Даты", "Дубликаты"] as tab}<button
        aria-pressed={tab === group}
        onclick={() => (group = tab)}
      >
        {tab} · {rows.filter((r) => tab === "Обзор" || r.group === tab).length}
      </button>{/each}
  </div>
  <div class="surface">
    {#each visible as row}
      <button class="issue" onclick={() => open(row.p)}>
        <b>{row.reason}</b><span>{full(row.p)}</span><small>
          {row.description}
        </small><ChevronRight />
      </button>
    {:else}<p>По выбранным проверкам замечаний нет.</p>{/each}
  </div>
</main>

<style>
  .seg {
    width: fit-content;
    margin-bottom: 20px;
  }
  .issue {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr 1.4fr auto;
    text-align: left;
    border-bottom: 1px solid var(--stroke);
    padding: 16px;
    gap: 12px;
  }
  .issue b {
    color: var(--accent);
  }
  @media (max-width: 800px) {
    .issue {
      grid-template-columns: 1fr;
    }
    .issue :global(svg) {
      display: none;
    }
  }
</style>
