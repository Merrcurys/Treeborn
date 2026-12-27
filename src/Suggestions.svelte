<script lang="ts">
  import { Check, ChevronDown } from "@lucide/svelte";
  let {
    label,
    options,
    value = $bindable(),
  }: { label: string; options: string[]; value: string } = $props();
  const id = $props.id();
  let shown = $state(false),
    filter = $state(""),
    active = $state(-1);
  let choices = $derived(
    options.filter((s) =>
      s.toLowerCase().includes(filter.toLowerCase().trim()),
    ),
  );
  let input: HTMLInputElement;
  function pick(option: string) {
    value = option;
    shown = false;
    input.focus();
  }
  function expand() {
    filter = "";
    active = options.indexOf(value);
    shown = true;
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape" && shown) {
      shown = false;
      e.stopPropagation();
      return;
    }
    if (e.key === "Enter" && shown && choices[active]) {
      e.preventDefault();
      pick(choices[active]);
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    if (!shown) expand();
    if (!choices.length) return;
    active =
      active < 0
        ? e.key === "ArrowUp"
          ? choices.length - 1
          : 0
        : (active + (e.key === "ArrowUp" ? -1 : 1) + choices.length) %
          choices.length;
    requestAnimationFrame(() =>
      document
        .getElementById(id + "-" + active)
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
</script>

<div class="suggestions">
  <label for={id}>{label}</label>
  <div class="field">
    <input
      {id}
      bind:this={input}
      autocomplete="off"
      role="combobox"
      aria-expanded={shown && !!choices.length}
      aria-controls={id + "-list"}
      aria-autocomplete="list"
      aria-activedescendant={shown && active >= 0
        ? id + "-" + active
        : undefined}
      placeholder="Выберите или введите"
      bind:value
      onclick={() => (shown ? (shown = false) : expand())}
      onblur={() => (shown = false)}
      onkeydown={keys}
      oninput={(e) => {
        filter = e.currentTarget.value;
        active = -1;
        shown = !options.includes(filter.trim());
      }}
    />
    <ChevronDown size={16} />
    {#if shown && choices.length}
      <div id={id + "-list"} role="listbox" aria-label={label} class="choices">
        {#each choices as item, i}
          <button
            type="button"
            tabindex="-1"
            role="option"
            aria-selected={value === item}
            id={id + "-" + i}
            class={{ active: active === i }}
            onmousedown={(e) => e.preventDefault()}
            onclick={() => pick(item)}
          >
            {item}{#if value === item}<Check size={16} />{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .suggestions {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  .field {
    position: relative;
  }
  .field input {
    padding-right: 34px;
    border-radius: 12px;
    outline: none;
  }
  .field > :global(svg) {
    position: absolute;
    top: 50%;
    right: 12px;
    transform: translateY(-50%);
    pointer-events: none;
  }
  .choices {
    position: absolute;
    left: 0;
    top: calc(100% + 5px);
    z-index: 4;
    width: 100%;
    padding: 6px;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--stroke);
    box-shadow: 0 10px 24px #172a2426;
    max-height: min(230px, 32vh);
    overflow-y: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
  }
  .choices button {
    width: 100%;
    text-align: left;
    justify-content: space-between;
    font-size: 14px;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .choices button.active,
  .choices button[aria-selected="true"] {
    color: var(--accent);
    background: var(--tint);
  }
</style>
