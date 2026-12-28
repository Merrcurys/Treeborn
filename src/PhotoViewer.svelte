<script lang="ts">
  import { tick } from "svelte";
  import { Download, X, ZoomIn, ZoomOut } from "@lucide/svelte";
  import type { Attachment } from "./tree";
  let {
    item,
    src,
    close,
    save,
  }: { item: Attachment; src: string; close: () => void; save: () => void } =
    $props();
  let viewport: HTMLDivElement;
  let zoomed = $state(false);
  let label = $derived(zoomed ? "Уменьшить" : "Увеличить");
  async function toggle(event?: MouseEvent) {
    const rect = viewport.getBoundingClientRect();
    const x = event?.detail ? event.clientX - rect.left : rect.width / 2;
    const y = event?.detail ? event.clientY - rect.top : rect.height / 2;
    zoomed = !zoomed;
    await tick();
    viewport.scrollTo(
      zoomed ? x * (viewport.scrollWidth / rect.width - 1) : 0,
      zoomed ? y * (viewport.scrollHeight / rect.height - 1) : 0,
    );
  }
</script>

<article class="light">
  <div class="row">
    <button class="download" onclick={save}>
      <Download /><span>{item.file.name}</span>
    </button>
    <button aria-label={label} title={label} onclick={() => toggle()}>
      {#if zoomed}<ZoomOut />{:else}<ZoomIn />{/if}
    </button>
    <button aria-label="Закрыть просмотр" onclick={close}><X /></button>
  </div>
  <div class="viewport" bind:this={viewport}>
    <button
      class={{ zoomed }}
      aria-label={label + " изображение"}
      onclick={toggle}
    >
      <img {src} alt={item.file.name} />
    </button>
  </div>
  {#if item.note}<p>{item.note}</p>{/if}
</article>

<style>
  article.light {
    width: min(94vw, 980px);
    padding: clamp(10px, 2vw, 22px);
    display: flex;
    flex-direction: column;
  }
  .download {
    min-width: 0;
    margin-right: auto;
  }
  .download span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .viewport {
    overflow: auto;
    height: 70dvh;
    overscroll-behavior: contain;
  }
  .viewport button {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    cursor: zoom-in;
    background: transparent;
  }
  .viewport button.zoomed {
    width: 300%;
    height: 300%;
    cursor: zoom-out;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  p {
    white-space: pre-wrap;
    overflow: auto;
    max-height: 14dvh;
    margin: 12px 0 0;
  }
</style>
