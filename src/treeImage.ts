import { restriction } from "./facts";
import type { layout } from "./layout";
import { avatarFile } from "./tree";
import {
  defaults,
  displayName,
  cardDates,
  maidenLine,
  memorialRibbon,
} from "./view";
export async function treeImage(
  graph: ReturnType<typeof layout>,
  placeholders: Map<string, string>,
  view: typeof defaults,
  labels: Map<string, string>,
  colors: Map<string, string>,
  dark: boolean,
  format: "png" | "jpeg",
  title: string,
) {
  if (!graph.nodes.length) throw Error("В дереве пока нет людей");
  await document.fonts.ready;
  const sx = view.horizontal ? 1.52 : 1,
    sy = view.horizontal ? 0.72 : 1;
  const w = graph.width * sx + 120,
    h = graph.height * sy + 170;
  const scale = Math.min(
    2,
    15000 / w,
    15000 / h,
    Math.sqrt(36000000 / (w * h)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Не удалось создать изображение");
  ctx.scale(scale, scale);
  ctx.fillStyle = dark ? "#152022" : "#f7f8f3";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2 + 12);
  ctx.save();
  ctx.scale(sx, sy);
  const bg = document.querySelector<HTMLCanvasElement>("canvas.botanical");
  if (view.background && bg) {
    ctx.globalAlpha = 0.15;
    ctx.drawImage(
      bg,
      -bg.offsetWidth / 2,
      -bg.offsetHeight / 2,
      bg.offsetWidth,
      bg.offsetHeight,
    );
    ctx.globalAlpha = 1;
  }
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  const stroke = dark ? "#9fb5a7" : "#60786a";
  for (const line of graph.lines) {
    ctx.save();
    ctx.translate(line.dx, 0);
    for (const seg of line.segments) {
      const path = new Path2D(seg.d);
      ctx.strokeStyle = colors.get(seg.id) || stroke;
      ctx.stroke(path);
    }
    ctx.restore();
  }
  ctx.restore();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const a of graph.hearts) {
    ctx.fillStyle = "#c77d6e";
    ctx.font = "22px Arial";
    ctx.fillText("♥", a.x * sx, a.y * sy);
  }
  const ribbon = new Path2D(memorialRibbon.path);
  const width = view.horizontal ? 286 : 190,
    height = view.horizontal ? 132 : 190;
  // В CSS рамка входит в размер карточки, а Canvas обводит по центру пути.
  const border = 2,
    inset = border / 2;
  for (const { p, x, y } of graph.nodes) {
    ctx.save();
    ctx.translate(x * sx, y * sy);
    ctx.beginPath();
    ctx.roundRect(
      -width / 2 + inset,
      -height / 2 + inset,
      width - border,
      height - border,
      12 - inset,
    );
    ctx.fillStyle = dark ? "#222f30" : "white";
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = border;
    const placeholder = placeholders.get(p.id)?.split("\n");
    if (placeholder && !restriction(p.record)) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (restriction(p.record)) {
      ctx.fillStyle = dark ? "#e3efea" : "#466a5d";
      ctx.font = '600 15px "Manrope Variable", sans-serif';
      ctx.fillText("Конфиденциально", 0, 0, width - 16);
      ctx.restore();
      continue;
    }
    if (view.ribbon && p.died) {
      ctx.save();
      ctx.translate(-width / 2 + border, -height / 2 + border);
      ctx.fillStyle = memorialRibbon.color(dark);
      ctx.fill(ribbon);
      ctx.restore();
    }
    const f = view.avatars && avatarFile(p);
    let portrait = false;
    if (f) {
      try {
        const img = await createImageBitmap(f);
        ctx.save();
        ctx.translate(view.horizontal ? -91 : 0, view.horizontal ? 0 : -65);
        ctx.beginPath();
        ctx.arc(0, 0, 39, 0, Math.PI * 2);
        ctx.clip();
        const crop = p.portrait!;
        const s = Math.min(img.width, img.height) / crop.zoom;
        ctx.drawImage(
          img,
          (img.width - s) * crop.x,
          (img.height - s) * crop.y,
          s,
          s,
          -39,
          -39,
          78,
          78,
        );
        img.close();
        ctx.restore();
        portrait = true;
      } catch {
        /* An unreadable portrait should not prevent exporting the tree. */
      }
    }
    const indent = portrait && view.horizontal ? 45 : 0;
    const space = width - indent * 2 - 18;
    const role = labels.get(p.id);
    const lines = [
      [view.relations && role !== placeholder?.[0] ? role : "", 13],
      [placeholder ? placeholder[0] : p.last, 17],
      [placeholder ? placeholder[1] : displayName(p, view.patronymic), 16],
      [view.maiden ? maidenLine(p) : "", 14, true],
      [cardDates(p, view.dates), 13],
    ] as const;
    let top =
      (portrait && !view.horizontal ? 35 : 0) -
      (lines.filter(([str]) => str).length - 1) * 11;
    for (const [text, size, italic] of lines)
      if (text) {
        ctx.fillStyle =
          size === 13
            ? dark
              ? "#a6cbbd"
              : "#466a5d"
            : dark
              ? "#f7faf9"
              : "#243933";
        ctx.font =
          (italic ? "italic 500 " : size === 13 ? "500 " : "700 ") +
          size +
          'px "Manrope Variable", sans-serif';
        ctx.fillText(text, indent, top, space);
        top += 22;
      }
    ctx.restore();
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/" + format, 0.95),
  );
  if (!blob) throw Error("Не удалось сохранить изображение такого размера");
  return new File([blob], title.replace(/[\\/:*?"<>|]/g, "_") + "." + format, {
    type: blob.type,
  });
}
