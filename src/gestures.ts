import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
type Pos = { x: number; y: number };
export function gestures(
  el: HTMLElement,
  pan: (dx: number, dy: number) => void,
  zoom: (factor: number, x: number, y: number) => void,
  resetView: () => void,
) {
  const pointers = new Map<number, Pos>();
  let cursor: Pos | undefined;
  let moved = false,
    initial: Pos | undefined;
  function scale(factor: number, clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect();
    zoom(
      factor,
      clientX - rect.left - rect.width / 2,
      clientY - rect.top - rect.height / 2,
    );
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const unit =
      e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
    // На тачпаде вертикальная прокрутка почти всегда имеет дрейф по X.
    const pinch = e.ctrlKey || e.metaKey;
    if (!pinch && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      pan(-e.deltaX * unit, -e.deltaY * unit);
      return;
    }
    const rate = pinch
      ? 0.012
      : e.deltaMode === 0 && Math.abs(e.deltaY) < 45
        ? 0.005
        : 0.0018;
    scale(
      Math.exp(Math.max(-1, Math.min(1, -e.deltaY * unit * rate))),
      e.clientX,
      e.clientY,
    );
  }
  function key(e: KeyboardEvent) {
    if (
      !(e.ctrlKey || e.metaKey) ||
      e.altKey ||
      document.querySelector(".overlay,.menu")
    )
      return;
    if (["+", "=", "-", "_", "0"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "0") resetView();
      else zoom(e.key === "-" || e.key === "_" ? 1 / 1.2 : 1.2, 0, 0);
    }
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 1) return;
    window.getSelection()?.removeAllRanges();
    const p = { x: e.clientX, y: e.clientY };
    if (!pointers.size) {
      initial = p;
      moved = false;
    }
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) moved = true;
    if (!(e.target as Element).closest("button"))
      el.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    cursor = { x: e.clientX, y: e.clientY };
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (e.pointerType === "mouse" && !e.buttons) {
      end(e);
      return;
    }
    const p = { x: e.clientX, y: e.clientY };
    if (!moved && initial && Math.hypot(p.x - initial.x, p.y - initial.y) < 4)
      return;
    moved = true;
    if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const old = Math.hypot(other.x - prev.x, other.y - prev.y);
      const next = Math.hypot(other.x - p.x, other.y - p.y);
      if (old > 2 && next > 2)
        scale(next / old, (prev.x + other.x) / 2, (prev.y + other.y) / 2);
    }
    const divisor = other ? 2 : 1;
    pan((p.x - prev.x) / divisor, (p.y - prev.y) / divisor);
    pointers.set(e.pointerId, p);
  }
  function end(e: PointerEvent) {
    pointers.delete(e.pointerId);
  }
  function reset() {
    pointers.clear();
    moved = false;
  }
  let last = 1;
  function gesture(e: Event) {
    e.preventDefault();
    const g = e as MouseEvent & { scale: number };
    if (e.type === "gesturestart") {
      last = g.scale || 1;
      return;
    }
    if (g.scale) {
      const bounds = el.getBoundingClientRect();
      scale(
        g.scale / last,
        g.clientX ?? bounds.left + bounds.width / 2,
        g.clientY ?? bounds.top + bounds.height / 2,
      );
      last = g.scale;
    }
  }
  const abort = new AbortController(),
    signal = abort.signal;
  if (isTauri()) {
    void listen<number>("treeborn-zoom", ({ payload }) => {
      if (
        signal.aborted ||
        !(payload > 0) ||
        document.querySelector(".overlay,.menu")
      )
        return;
      const rect = el.getBoundingClientRect();
      if (cursor && cursor.y >= rect.top && cursor.y <= rect.bottom)
        scale(payload, cursor.x, cursor.y);
      else zoom(payload, 0, 0);
    })
      .then((unlisten) => {
        if (signal.aborted) unlisten();
        else signal.addEventListener("abort", unlisten, { once: true });
      })
      .catch((err) => console.warn("Недоступен системный масштаб", err));
  }
  window.addEventListener("keydown", key, { signal });
  el.addEventListener("wheel", wheel, {
    passive: false,
    signal,
    capture: true,
  });
  el.addEventListener("pointerdown", down, { signal });
  window.addEventListener("pointermove", move, { signal });
  window.addEventListener("pointerup", end, { signal });
  window.addEventListener("pointercancel", end, { signal });
  window.addEventListener("blur", reset, { signal });
  el.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
  el.addEventListener(
    "click",
    (e) => {
      if (moved && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true, signal },
  );
  for (const type of ["gesturestart", "gesturechange"])
    el.addEventListener(type, gesture, { passive: false, signal });
  return () => abort.abort();
}
