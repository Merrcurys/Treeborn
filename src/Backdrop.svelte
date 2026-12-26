<script lang="ts">
  import type { layout } from "./layout";
  let {
    graph,
    root,
    reverse,
  }: { graph: ReturnType<typeof layout>; root: string; reverse: boolean } =
    $props();
  let origin = $derived(graph.nodes.find((n) => n.p.id === root));
  let branches = $derived.by(() => {
    const nodes = new Map(graph.nodes.map((n) => [n.p.id, n]));
    return graph.lines.flatMap((line) => {
      const start = nodes.get(line.ids[0])!;
      const parents = line.ids
        .map((id) => nodes.get(id)!)
        .filter((n) => n.y === start.y);
      const x = parents.reduce((sum, n) => sum + n.x, 0) / parents.length;
      const y = start.y;
      const children = line.ids
        .map((id) => nodes.get(id)!)
        .filter((n) => n.y !== y);
      const fork = y + (reverse ? -105 : 105);
      return [
        ...children.map((n) => ({
          d:
            "M" +
            n.x +
            " " +
            n.y +
            " C" +
            n.x +
            " " +
            (n.y * 0.6 + fork * 0.4) +
            " " +
            x +
            " " +
            (n.y * 0.25 + fork * 0.75) +
            " " +
            x +
            " " +
            fork,
          w: Math.max(14, 32 + (y / graph.height) * 32),
        })),
        ...parents.map((n) => ({
          d:
            "M" +
            x +
            " " +
            fork +
            " Q" +
            (x + (n.x - x) * 0.15) +
            " " +
            y +
            " " +
            n.x +
            " " +
            n.y,
          w: 20,
        })),
      ];
    });
  });

  let canvas: HTMLCanvasElement;
  let width = $derived(graph.width + 300),
    height = $derived(graph.height + 550);
  $effect(() => {
    const scale = Math.min(
      1,
      4096 / width,
      4096 / height,
      Math.sqrt(7000000 / (width * height)),
    );
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(width / 2, height / 2);
    ctx.fillStyle = "#87684d";
    if (origin) {
      const x = origin.x,
        y = origin.y;
      ctx.fill(
        new Path2D(
          "M" +
            (x - 90) +
            " " +
            height / 2 +
            " Q" +
            (x - 48) +
            " " +
            (y + 120) +
            " " +
            (x - 20) +
            " " +
            y +
            " L" +
            (x + 20) +
            " " +
            y +
            " Q" +
            (x + 42) +
            " " +
            (y + 100) +
            " " +
            (x + 95) +
            " " +
            height / 2 +
            "Z",
        ),
      );
    }
    ctx.lineCap = "round";
    ctx.strokeStyle = "#826c55";
    for (const b of branches) {
      ctx.lineWidth = b.w;
      ctx.stroke(new Path2D(b.d));
    }
    const twig = new Path2D(
      "M0 0 Q98 -35 162 -112 M90 -50 Q120 -110 107 -144 M70 -36 Q110 -10 145 -14",
    );
    const leaf = new Path2D("M0 0 Q4 -18 36 -20 Q24 4 0 0Z");
    ctx.fillStyle = "#69905b";
    ctx.lineWidth = 4;
    graph.nodes.forEach((n, i) => {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.scale(side, 1);
        ctx.rotate((((i * 37 + side * 22) % 64) - 30) * 0.017);
        ctx.stroke(twig);
        for (const [x, y, a] of [
          [95, -56, 0],
          [106, -94, -1.5],
          [108, -120, -0.3],
          [107, -144, -1],
          [132, -83, -1],
          [145, -96, 0.5],
          [162, -112, 0],
          [104, -20, 1.3],
          [130, -14, 0],
          [140, -14, 1],
        ]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a);
          ctx.fill(leaf);
          ctx.restore();
        }
        ctx.restore();
      }
    });
  });
</script>

<canvas
  bind:this={canvas}
  class="botanical"
  aria-hidden="true"
  style:width={width + "px"}
  style:height={height + "px"}
></canvas>

<style>
  .botanical {
    position: absolute;
    pointer-events: none;
    opacity: 0.15;
    transform: translate(-50%, -50%);
  }
</style>
