<script lang="ts">
  import { onMount } from "svelte";
  import { Check, Minus, Plus, RotateCcw, X } from "@lucide/svelte";
  import { centered, type Crop } from "./tree";

  let {
    src,
    initial,
    apply,
    cancel,
    first = false,
  }: {
    src: string;
    initial: Crop;
    apply: (crop: Crop) => void;
    cancel: () => void;
    first?: boolean;
  } = $props();

  let dialog: HTMLDialogElement;
  let frame: HTMLButtonElement;
  let crop = $state<Crop>(centered(""));
  let ratio = $state(0),
    failed = $state(false);
  let drag: { id: number; x: number; y: number } | undefined;
  onMount(() => {
    crop = { ...initial };
    dialog.showModal();
  });
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  function move(dx: number, dy: number) {
    if (!ratio) return;
    const size = frame.clientWidth;
    const width = Math.max(1, ratio) * crop.zoom - 1;
    const height = Math.max(1, 1 / ratio) * crop.zoom - 1;
    if (width > 0) crop.x = clamp(crop.x - dx / (size * width));
    if (height > 0) crop.y = clamp(crop.y - dy / (size * height));
  }
  function scale(value: number) {
    // При изменении масштаба сохраняем центр выбранного лица.
    if (!ratio) return;
    const next = Math.max(1, Math.min(8, value));
    function anchored(pos: number, span: number) {
      const w = span * next;
      if (w === 1) return 0.5;
      return clamp(
        (((0.5 + pos * (span * crop.zoom - 1)) * next) / crop.zoom - 0.5) /
          (w - 1),
      );
    }
    crop.x = anchored(crop.x, Math.max(1, ratio));
    crop.y = anchored(crop.y, Math.max(1, 1 / ratio));
    crop.zoom = next;
  }
</script>

<dialog
  bind:this={dialog}
  aria-label="Кадрирование аватара"
  oncancel={(e) => {
    e.preventDefault();
    cancel();
  }}
>
  <div class="row">
    <h2>Кадрирование аватара</h2>
    <button type="button" aria-label="Закрыть кадрирование" onclick={cancel}>
      <X />
    </button>
  </div>
  <p>Передвиньте фото и измените масштаб. Оригинал сохранится целиком.</p>
  <button
    type="button"
    class="frame"
    bind:this={frame}
    aria-label="Положение фотографии"
    onpointerdown={(e) => {
      if (e.button !== 0) return;
      frame.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }}
    onpointermove={(e) => {
      if (drag?.id !== e.pointerId) return;
      move(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }}
    onlostpointercapture={() => (drag = undefined)}
    onwheel={(e) => {
      e.preventDefault();
      scale(crop.zoom * Math.exp(-e.deltaY * 0.002));
    }}
    onkeydown={(e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
        return;
      e.preventDefault();
      move(
        e.key === "ArrowLeft" ? -5 : e.key === "ArrowRight" ? 5 : 0,
        e.key === "ArrowUp" ? -5 : e.key === "ArrowDown" ? 5 : 0,
      );
    }}
  >
    <img
      alt=""
      {src}
      draggable="false"
      onload={(e) => {
        const image = e.currentTarget as HTMLImageElement;
        ratio = image.naturalWidth / image.naturalHeight;
      }}
      onerror={() => (failed = true)}
      style:object-position={crop.x * 100 + "% " + crop.y * 100 + "%"}
      style:transform-origin={crop.x * 100 + "% " + crop.y * 100 + "%"}
      style:transform={"scale(" + crop.zoom + ")"}
    />
  </button>
  {#if failed}<p role="alert">
      Не удалось открыть фото. Можно оставить файл без аватара.
    </p>{/if}
  <div class="controls">
    <button
      type="button"
      title="Уменьшить фото"
      onclick={() => scale(crop.zoom - 0.1)}
    >
      <Minus />
    </button>
    <input
      type="range"
      min="1"
      max="8"
      step="0.01"
      value={crop.zoom}
      oninput={(e) => scale(e.currentTarget.valueAsNumber)}
      aria-label="Масштаб аватара"
    />
    <button
      type="button"
      title="Увеличить фото"
      onclick={() => scale(crop.zoom + 0.1)}
    >
      <Plus />
    </button>
    <output>{Math.round(crop.zoom * 100)}%</output>
    <button
      type="button"
      title="Сбросить кадр"
      onclick={() => (crop = centered(initial.id))}
    >
      <RotateCcw />
    </button>
  </div>
  <div class="row wrap">
    <button type="button" onclick={cancel}>
      {first ? "Без аватара" : "Отмена"}
    </button>
    <button
      type="button"
      class="primary"
      disabled={!ratio || failed}
      onclick={() => apply({ ...crop })}
    >
      <Check />Применить
    </button>
  </div>
</dialog>

<style>
  dialog {
    width: min(460px, 94vw);
    max-height: 92dvh;
    background: var(--surface);
    color: inherit;
    border: 1px solid var(--stroke);
    border-radius: 20px;
    padding: 20px;
    box-shadow: 0 12px 50px #12292330;
  }
  dialog::backdrop {
    background: #10282080;
    backdrop-filter: blur(4px);
  }
  h2 {
    font-family: inherit;
    font-weight: 700;
    font-size: 19px;
  }
  p {
    margin: 8px 0 16px;
    font-size: 14px;
  }
  .frame {
    display: block;
    padding: 0;
    width: min(100%, 46dvh);
    aspect-ratio: 1;
    margin: auto;
    position: relative;
    overflow: hidden;
    border-radius: 12px;
    cursor: grab;
    background: var(--page);
    touch-action: none;
    user-select: none;
  }
  .frame:active {
    cursor: grabbing;
  }
  .frame::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 2px solid #fff;
    box-shadow: 0 0 0 300px #10211999;
  }
  img {
    position:absolute;
    inset:0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    display: block;
  }
  .controls {
    display: flex;
    gap: 3px;
    align-items: center;
    margin: 14px 0;
  }
  .controls button {
    padding: 7px;
  }
  output {
    min-width: 50px;
    text-align: center;
    font-size: 13px;
  }
  input {
    padding: 0;
    accent-color: var(--green);
  }
</style>
