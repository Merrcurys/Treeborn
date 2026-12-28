<script lang="ts">
  import { onMount } from "svelte";
  import { Channel, isTauri, invoke } from "@tauri-apps/api/core";
  import { getVersion } from "@tauri-apps/api/app";
  import { RefreshCw, Download, X, Archive } from "@lucide/svelte";
  import { version } from "../package.json";
  import { latest, type Release } from "./updates";

  let {
    save,
    backup,
  }: { save: () => Promise<boolean>; backup: () => Promise<void> } = $props();
  let dialog: HTMLDialogElement;
  let installed = $state(version);
  let available = $state<Release | null>(null);
  let error = $state("");
  let checking = $state(false);
  let working = $state(false);
  let stage = $state("");
  let request: AbortController | undefined;
  const title = $derived(
    available
      ? "Доступно обновление Treeborn " + available.tag
      : "Проверить обновления",
  );

  onMount(() => {
    if (isTauri()) void check();
    return () => request?.abort();
  });

  async function check() {
    if (checking || working) return;
    checking = true;
    stage = "";
    error = "";
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      if (isTauri()) installed = await getVersion();
      available = await latest(installed, controller.signal);
    } catch (e) {
      error =
        e instanceof Error &&
        !(e instanceof TypeError) &&
        !controller.signal.aborted
          ? e.message
          : "Не удалось связаться с GitHub. Проверьте подключение к интернету.";
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
  }

  async function download() {
    if (!isTauri() || !available || checking || working) return;
    working = true;
    stage = "Сохраняем дерево…";
    error = "";
    try {
      if (!(await save())) {
        error = "Не удалось сохранить дерево. Загрузка отменена.";
        return;
      }
      const progress = new Channel<number>();
      stage = "Загружаем обновление…";
      progress.onmessage = (percent) => {
        stage =
          percent > 100
            ? "Устанавливаем обновление…"
            : "Загружаем обновление · " + percent + "%";
      };
      await invoke("install_update", { tag: available.tag, progress });
    } catch (e) {
      error = typeof e === "string" ? e : "Не удалось обновить приложение.";
    } finally {
      stage = "";
      working = false;
    }
  }
</script>

<button
  class={{ update: true, available: !!available, checking }}
  {title}
  aria-label="Проверить обновления"
  aria-haspopup="dialog"
  onclick={() => {
    dialog.showModal();
    void check();
  }}
>
  <RefreshCw />
</button>

<dialog
  bind:this={dialog}
  oncancel={(event) => {
    if (working) event.preventDefault();
  }}
  aria-labelledby="updates-title"
>
  <div class="row">
    <h2 id="updates-title">Обновления Treeborn</h2>
    <button
      disabled={working}
      aria-label="Закрыть обновления"
      onclick={() => dialog.close()}
    >
      <X />
    </button>
  </div>
  <small>Установлена версия {installed}</small>
  <div aria-live="polite">
    {#if checking}
      <p>Проверяем обновления…</p>
    {:else}
      {#if error}<p>{error}</p>{/if}
      {#if available}
        <strong>Доступна версия {available.tag}</strong>
        <p>
          Treeborn сохранит дерево, загрузит и проверит обновление, затем
          установит его и перезапустится.
        </p>
        {#if stage}<p>{stage}</p>{/if}
        <button
          class="primary"
          disabled={working || !!error}
          onclick={download}
        >
          <Download />Обновить и перезапустить
        </button>
        <button
          disabled={working}
          onclick={() => {
            dialog.close();
            void backup();
          }}
        >
          <Archive />Сохранить копию дерева в ZIP
        </button>
      {:else if !error}
        <p>У вас актуальная версия Treeborn.</p>
      {/if}
    {/if}
  </div>
  <button disabled={checking || working} onclick={check}>
    <RefreshCw />Проверить снова
  </button>
</dialog>

<style>
  button.update.available,
  button.update.available:hover {
    background: #ffdf80;
    color: #594005;
    box-shadow: inset 0 0 0 1px #b6841838;
  }
  @media (prefers-reduced-motion: no-preference) {
    .checking :global(svg) {
      animation: spin 1s linear infinite;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  dialog {
    background: var(--surface);
    color: inherit;
    border: 1px solid var(--stroke);
    border-radius: 18px;
    padding: 22px;
    width: min(440px, 94vw);
    max-height: 90dvh;
    box-shadow: 0 12px 45px #19281c30;
  }
  dialog::backdrop {
    background: #142b234a;
    backdrop-filter: blur(3px);
  }
  dialog h2 {
    font-weight: 600;
    font-family: inherit;
    font-size: 19px;
  }
  dialog strong {
    display: block;
    margin-top: 18px;
    color: var(--accent);
  }
  dialog p {
    font-size: 14px;
    line-height: 1.55;
    margin: 14px 0;
  }
  dialog button {
    margin: 6px 0;
  }
  dialog div[aria-live] button {
    width: 100%;
    height: auto;
    padding: 12px;
  }
</style>
