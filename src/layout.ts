import type { Tree, Person } from "./tree";
type Node = { p: Person; x: number; y: number; offset: number };
type Group = { nodes: Node[]; center: number; half: number };
const size = 190,
  pairStep = 226;
const mean = (values: number[]) =>
  values.reduce((sum, x) => sum + x, 0) / values.length;

// Project desired family centers onto the row without allowing cards to overlap.
function pack(
  groups: Group[],
  target: (g: Group) => number,
  siblings: (a: Node, b: Node) => boolean,
) {
  const pools: {
    start: number;
    end: number;
    weight: number;
    center: number;
  }[] = [];
  let offset = 0;
  groups.forEach((g, i) => {
    const prev = groups[i - 1];
    if (prev)
      offset +=
        prev.half +
        g.half +
        (siblings(prev.nodes[prev.nodes.length - 1], g.nodes[0]) ? 26 : 92);
    g.center = offset;
    pools.push({ start: i, end: i, weight: 1, center: target(g) - offset });
    while (pools.length > 1) {
      const b = pools[pools.length - 1],
        a = pools[pools.length - 2];
      if (a.center <= b.center) break;
      a.center =
        (a.center * a.weight + b.center * b.weight) / (a.weight + b.weight);
      a.weight += b.weight;
      a.end = b.end;
      pools.pop();
    }
  });
  for (const pool of pools)
    for (let i = pool.start; i <= pool.end; i++) {
      const g = groups[i];
      g.center += pool.center;
      for (const n of g.nodes) n.x = g.center + n.offset;
    }
}

export function layout(
  t: Tree,
  reverse = false,
  colors: Map<string, string> = new Map(),
) {
  // Pack independent family trees side by side so their branches never interleave.
  const parent = new Map(t.people.map((p) => [p.id, p.id]));
  function find(id: string) {
    let head = id;
    while (parent.has(head) && parent.get(head) !== head)
      head = parent.get(head)!;
    while (parent.has(id) && parent.get(id) !== head) {
      const next = parent.get(id)!;
      parent.set(id, head);
      id = next;
    }
    return head;
  }
  for (const f of t.families) {
    const first = f.parents[0] ?? f.children[0];
    if (!first) continue;
    const key = find(first);
    for (const id of [...f.parents, ...f.children]) parent.set(find(id), key);
  }
  const parts = new Map<string, Tree>();
  for (const p of t.people) {
    const key = find(p.id);
    if (!parts.has(key))
      parts.set(key, { people: [], families: [], title: "", root: t.root });
    parts.get(key)!.people.push(p);
  }
  for (const f of t.families) {
    const first = f.parents[0] ?? f.children[0];
    if (first) parts.get(find(first))?.families.push(f);
  }
  if (parts.size <= 1) return component(t, reverse, colors);
  const blocks = [...parts.values()]
    .sort((a, b) => b.people.length - a.people.length)
    .map((part) => component(part, reverse, colors));
  const gap = 150;
  const width = blocks.reduce((sum, b) => sum + b.width + gap, -gap);
  let cursor = -width / 2;
  const output: ReturnType<typeof component> = {
    nodes: [],
    lines: [],
    hearts: [],
    width,
    height: 0,
    count: 0,
    intersections: 0,
  };
  for (const b of blocks) {
    const dx = cursor + b.width / 2;
    for (const n of b.nodes) {
      n.x += dx;
      output.nodes.push(n);
    }
    for (const h of b.hearts) {
      h.x += dx;
      output.hearts.push(h);
    }
    for (const line of b.lines) output.lines.push({ ...line, dx });
    output.height = Math.max(b.height, output.height);
    output.count = Math.max(b.count, output.count);
    cursor += b.width + gap;
  }
  return output;
}
function component(t: Tree, reverse: boolean, colors: Map<string, string>) {
  const nodes = t.people.map((p) => ({ p, x: 0, y: 0, offset: 0 }));
  const byId = new Map(nodes.map((n) => [n.p.id, n]));
  const edges = new Map(
    nodes.map((n) => [
      n,
      { up: [] as Node[], down: [] as Node[], mates: [] as Node[], siblings: [] as Node[] },
    ]),
  );
  const roles = new Map<string, string>();
  for (const f of t.families)
    for (const link of f.record?.children ?? []) {
      if (link.tag === "HUSB" || link.tag === "WIFE")
        roles.set(link.value, link.tag === "HUSB" ? "M" : "F");
    }
  function side(n: Node) {
    const sex = ["M", "F"].includes(n.p.sex) ? n.p.sex : roles.get(n.p.id);
    return sex === "M" ? -1 : sex === "F" ? 1 : 0;
  }
  const siblingGroups = t.families
    .filter((f) => !f.parents.length && f.children.length > 1)
    .map((f) => f.children.map((id) => byId.get(id)!));
  for (const group of siblingGroups) {
    const [first, ...others] = group;
    edges.get(first)!.siblings.push(...others);
    for (const sibling of others) edges.get(sibling)!.siblings.push(first);
  }
  const families = t.families
    .map((f) => ({
      parents: f.parents
        .map((id) => byId.get(id)!)
        .filter(Boolean)
        .sort((a, b) => side(a) - side(b)),
      children: f.children.map((id) => byId.get(id)!).filter(Boolean),
    }))
    .filter((f) => f.parents.length);
  for (const f of families)
    for (const p of f.parents) {
      const e = edges.get(p)!;
      for (const c of f.children) {
        e.down.push(c);
        edges.get(c)!.up.push(p);
      }
      for (const other of f.parents)
        if (other !== p && !e.mates.includes(other)) e.mates.push(other);
    }
  // Опорный союз ведёт к выбранному человеку. Порядок записей о браках
  // не определяет, какая семья должна оказаться в центре.
  const root = byId.get(t.root ?? "") ?? nodes[0];
  const ancestors = new Map<Node, number>();
  if (root) ancestors.set(root, 0);
  for (const [child, depth] of ancestors)
    for (const parent of edges.get(child)!.up)
      if (!ancestors.has(parent)) ancestors.set(parent, depth + 1);
  const unions = new Map<Node, typeof families>();
  // Учитываем каждый союз один раз, включая семьи с одним родителем.
  for (const f of families) {
    const first = f.parents[0];
    if (!unions.has(first)) unions.set(first, []);
    unions.get(first)!.push(f);
  }
  const levels = new Map<Node, number>();
  const rows = new Map<number, Group[]>();
  for (const start of nodes) {
    if (levels.has(start)) continue;
    const q = [start];
    levels.set(start, 0);
    for (const n of q) {
      const e = edges.get(n)!;
      for (const [list, d] of [
        [e.mates, 0],
        [e.siblings, 0],
        [e.up, -1],
        [e.down, 1],
      ] as const)
        for (const next of list)
          if (!levels.has(next)) {
            levels.set(next, levels.get(n)! + d);
            q.push(next);
          }
    }
  }
  // Внешние супруги и их следующие браки остаются на стороне своего родителя.
  const primary = new Map<Group, Node[]>();
  function orderPartners(members: Node[]) {
    const candidates = members.flatMap((p) =>
      (unions.get(p) ?? []).filter(
        (f) =>
          f.parents.length === 2 && levels.get(p) === levels.get(f.parents[1]),
      ),
    );
    const depth = (f: (typeof families)[number]) =>
      f.children.reduce(
        (min, c) => Math.min(min, ancestors.get(c) ?? Infinity),
        Infinity,
      );
    const degree = (f: (typeof families)[number]) =>
      f.parents.reduce((sum, p) => sum + edges.get(p)!.mates.length, 0);
    const main = candidates.sort(
      (a, b) =>
        depth(a) - depth(b) ||
        degree(b) - degree(a) ||
        b.children.length - a.children.length,
    )[0];
    if (!main || members.length <= 2) {
      members.sort((a, b) => side(a) - side(b));
      return main && Number.isFinite(depth(main)) ? main.parents : undefined;
    }
    const [left, right] = main.parents;
    const rank = new Map<Node, number>([
      [left, -1],
      [right, 1],
    ]);
    for (const [p, pos] of rank)
      for (const mate of edges.get(p)!.mates)
        if (!rank.has(mate) && levels.get(mate) === levels.get(p))
          rank.set(mate, pos + Math.sign(pos));
    members.sort(
      (a, b) => rank.get(a)! - rank.get(b)! || a.p.id.localeCompare(b.p.id),
    );
    return main.parents;
  }
  const taken = new Set<Node>();
  for (const start of [...nodes].sort(
    (a, b) => edges.get(a)!.mates.length - edges.get(b)!.mates.length,
  )) {
    if (taken.has(start)) continue;
    const level = levels.get(start)!;
    const members = [start];
    taken.add(start);
    for (const n of members)
      for (const mate of edges.get(n)!.mates)
        if (!taken.has(mate) && levels.get(mate) === level) {
          members.push(mate);
          taken.add(mate);
        }
    const pair = orderPartners(members);
    if (!rows.has(level)) rows.set(level, []);
    const group = {
      nodes: members,
      half: (size + (members.length - 1) * pairStep) / 2,
      center: 0,
    };
    if (pair) primary.set(group, pair);
    rows.get(level)!.push(group);
  }
  const layers = [...rows.keys()]
    .sort((a, b) => a - b)
    .map((k) => rows.get(k)!);
  const sibling = (a: Node, b: Node) =>
    edges.get(a)!.siblings.includes(b) || edges.get(a)!.up.some((p) => edges.get(b)!.up.includes(p));
  function offsets(g: Group) {
    g.nodes.forEach(
      (n, j) => (n.offset = (j - (g.nodes.length - 1) / 2) * pairStep),
    );
  }
  for (const row of layers) {
    row.forEach(offsets);
    pack(row, () => 0, sibling);
  }
  // Order families by the branches entering and leaving them, independent of GEDCOM record order.
  for (let pass = 0; pass < 10; pass++) {
    const direction = pass % 2 ? "down" : "up";
    for (const row of direction === "up" ? layers : [...layers].reverse()) {
      const targets = new Map<Group, number>();
      for (const g of row) {
        if (
          direction === "up" &&
          g.nodes.length === 2 &&
          side(g.nodes[0]) === side(g.nodes[1])
        ) {
          const [a, b] = g.nodes.map((n) => edges.get(n)!.up);
          if (
            a.length &&
            b.length &&
            mean(a.map((n) => n.x)) > mean(b.map((n) => n.x))
          ) {
            g.nodes.reverse();
            offsets(g);
          }
        }
        const goals = g.nodes.flatMap((n) => {
          const links = edges.get(n)!;
          const near = links[direction];
          if (!near.length) return [];
          return [mean(near.map((v) => v.x)) - n.offset];
        });
        targets.set(g, goals.length ? mean(goals) : g.center);
      }
      row.sort((a, b) => targets.get(a)! - targets.get(b)!);
      pack(row, (g) => targets.get(g)!, sibling);
    }
  }
  for (const [i, row] of layers.entries())
    for (const g of row) for (const n of g.nodes) n.y = i;
  // Отделяем ветви родителей вместе с боковыми родственниками.
  // Ветви, сходящиеся у общего предка, не разделяем искусственно.
  const owner = new Map<Node, Group>();
  const adjacent = new Map<Group, Set<Group>>();
  for (const g of layers.flat()) {
    adjacent.set(g, new Set());
    for (const n of g.nodes) owner.set(n, g);
  }
  for (const n of nodes)
    for (const parent of edges.get(n)!.up) {
      const a = owner.get(n)!,
        b = owner.get(parent)!;
      adjacent.get(a)!.add(b);
      adjacent.get(b)!.add(a);
    }
  const splits: { center: Group; branches: Map<Group, number> }[] = [];
  for (const g of layers.flat()) {
    const pair = primary.get(g);
    const center = pair ? mean(pair.map((p) => p.offset)) : 0;
    const anchors = g.nodes.filter((n) => edges.get(n)!.up.length);
    if (anchors.length < 2 && !pair) continue;
    const branches = new Map<Group, number>();
    function mark(neighbors: Node[], position: number) {
      const branch = new Set(neighbors.map((n) => owner.get(n)!));
      branch.delete(g);
      for (const near of branch)
        for (const next of adjacent.get(near)!)
          if (next !== g) branch.add(next);
      for (const item of branch) {
        const previous = branches.get(item);
        branches.set(
          item,
          previous === undefined || previous === position ? position : NaN,
        );
      }
    }
    // В следующем поколении двоюродные родственники идут дальше от
    // центра, чем дети родителей от всех их браков.
    for (const n of anchors) {
      const pos = n.offset - center;
      mark(edges.get(n)!.up, pos + Math.sign(pos) * g.half * 2);
    }
    // Дети от других браков и их потомки следуют за своим союзом,
    // даже если второй родитель скрыт фильтром вида дерева.
    if (pair)
      for (const p of g.nodes)
        for (const f of unions.get(p) ?? [])
          mark(f.children, mean(f.parents.map((n) => n.offset)) - center);
    for (const [item, pos] of branches)
      if (!Number.isFinite(pos)) branches.delete(item);
    if (branches.size) splits.push({ center: g, branches });
  }
  function separate() {
    for (const { center, branches } of splits)
      for (const row of layers) {
        const chosen = row.filter((g) => g === center || branches.has(g));
        chosen.sort((a, b) => (branches.get(a) ?? 0) - (branches.get(b) ?? 0));
        let next = 0;
        row.forEach((g, i) => {
          if (g === center || branches.has(g)) row[i] = chosen[next++];
        });
      }
  }
  separate();
  const base = layers.map((row) => row.slice());
  const members = new Map(layers.flat().map((g) => [g, g.nodes.slice()]));
  let bestScore = Infinity;
  let best: ReturnType<typeof route> | undefined;
  const count = nodes.length <= 250 ? 6 : 1;
  for (let attempt = 0; attempt < count; attempt++) {
    layers.forEach((row, i) => row.splice(0, row.length, ...base[i]));
    for (const [g, list] of members) {
      g.nodes = list.slice();
      offsets(g);
    }
    if (attempt || count === 1)
      orderBranches(layers, families, attempt + 1, side);
    separate();
    const candidate = route();
    const score =
      candidate.intersections * 100000 + candidate.width + candidate.height;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
    if (!candidate.intersections) break;
  }
  return best!;
  function route() {
    for (const row of layers) {
      row.forEach(offsets);
      pack(row, () => 0, sibling);
    }
    for (let i = 0; i < 12; i++) {
      for (const row of i % 2 ? [...layers].reverse() : layers) {
        const target = new Map(
          row.map((g) => {
            const goals = g.nodes.flatMap((n) => {
              const e = edges.get(n)!;
              return [e.up, e.down]
                .filter((a) => a.length)
                .map((a) => mean(a.map((v) => v.x)) - n.offset);
            });
            return [g, goals.length ? mean(goals) : g.center];
          }),
        );
        pack(row, (g) => target.get(g)!, sibling);
      }
    }
    // Align each sibling block as a unit, without moving unrelated branches.
    const siblingsByFirst = new Map<Node, (typeof families)[number]>();
    for (const f of families) {
      if (f.children.length < 2) continue;
      const first = f.children.reduce((a, b) => (a.x < b.x ? a : b));
      siblingsByFirst.set(first, f);
    }
    const single = new Map<Node, Node[]>();
    for (const f of families)
      if (f.children.length === 1) single.set(f.children[0], f.parents);
    for (const row of layers) {
      const owner = new Map<Node, number>();
      row.forEach((g, i) => g.nodes.forEach((n) => owner.set(n, i)));
      for (const [first, start] of owner) {
        const family = siblingsByFirst.get(first);
        if (!family || family.children.some((c) => !owner.has(c))) continue;
        const children = new Set(family.children);
        const end = Math.max(...family.children.map((c) => owner.get(c)!));
        const block = row.slice(start, end + 1);
        if (
          block.some(
            (g) =>
              !g.nodes.some((n) => children.has(n)) ||
              g.nodes.some((n) => !children.has(n) && edges.get(n)!.up.length),
          )
        )
          continue;
        const last = Math.max(...family.children.map((n) => n.x));
        const delta =
          mean(family.parents.map((n) => n.x)) - (first.x + last) / 2;
        const left = row[start].center - row[start].half;
        const right = row[end].center + row[end].half;
        const prev = row[start - 1],
          next = row[end + 1];
        if (prev && left + delta < prev.center + prev.half + 24) continue;
        if (next && right + delta > next.center - next.half - 24) continue;
        for (const g of block) {
          g.center += delta;
          for (const member of g.nodes) member.x = g.center + member.offset;
        }
      }
      for (const sequence of [row, [...row].reverse()])
        for (const g of sequence) {
          const anchors = g.nodes.filter((n) => single.has(n));
          if (anchors.length !== 1) continue;
          const n = anchors[0],
            parents = single.get(n)!;
          if (levels.get(parents[0])! >= levels.get(n)!) continue;
          const goal = mean(parents.map((p) => p.x)) - n.offset;
          const i = row.indexOf(g),
            prev = row[i - 1],
            next = row[i + 1];
          if (prev && goal - prev.center < prev.half + g.half + 24) continue;
          if (next && next.center - goal < next.half + g.half + 24) continue;
          g.center = goal;
          for (const member of g.nodes) member.x = goal + member.offset;
        }
    }
    let left = Infinity,
      right = -Infinity;
    for (const n of nodes) {
      left = Math.min(left, n.x);
      right = Math.max(right, n.x);
    }
    for (const n of nodes) n.x -= (left + right) / 2;
    const lines: {
        path: string;
        ids: string[];
        dx: number;
        segments: { id: string; d: string }[];
      }[] = [],
      hearts: { x: number; y: number }[] = [];
    const sign = reverse ? -1 : 1;
    const lanes = new Map<number, number>();
    const links = families.map((f) => {
      const x = mean(f.parents.map((n) => n.x)),
        xs = [x, ...f.children.map((n) => n.x)];
      const lo = Math.min(...xs),
        hi = Math.max(...xs);
      return { ...f, x, level: levels.get(f.parents[0])!, lo, hi, lane: 0 };
    });
    // Score the two possible vertical orders of overlapping family connectors.
    function crossings(a: (typeof links)[number], b: (typeof links)[number]) {
      if (a.level !== b.level) return 0;
      const cuts = (x: number, l: number, r: number) =>
        x >= l && x <= r ? 1 : 0;
      return (
        cuts(b.x, a.lo, a.hi) +
        a.children.reduce((sum, c) => sum + cuts(c.x, b.lo, b.hi), 0)
      );
    }
    const tracks: typeof links = [];
    for (const a of links) {
      if (!a.children.length) continue;
      let cost = 0,
        lowest = 0,
        at = 0;
      tracks.forEach((b, j) => {
        cost += crossings(b, a) - crossings(a, b);
        if (cost < lowest) {
          at = j + 1;
          lowest = cost;
        }
      });
      tracks.splice(at, 0, a);
    }
    tracks.forEach((a, i) => {
      for (let j = 0; j < i; j++) {
        const b = tracks[j];
        if (a.level === b.level && a.lo <= b.hi + 10 && b.lo <= a.hi + 10)
          a.lane = Math.max(a.lane, b.lane + 1);
      }
      lanes.set(a.level, Math.max(lanes.get(a.level) ?? 0, a.lane));
    });
    let h = 0;
    for (const row of layers) {
      for (const g of row) for (const n of g.nodes) n.y = h;
      h += 272 + (lanes.get(levels.get(row[0].nodes[0])!) ?? 0) * 16;
    }
    const last = layers.length ? layers[layers.length - 1][0].nodes[0].y : 0;
    for (const n of nodes) n.y = (n.y - last / 2) * sign;
    // У братьев и сестёр без известных родителей только общая линия,
    // без вымышленных карточек и значка брака.
    for (const group of siblingGroups) {
      const sorted = [...group].sort((a,b) => a.x - b.x);
      const track = sorted[0].y - sign * 155;
      const segments = sorted.map((n, i) => ({
        id: n.p.id,
        d: `M${n.x} ${n.y} V${track}` + (i ? ` H${sorted[i - 1].x}` : ""),
      }));
      lines.push({ path: segments.map((s) => s.d).join(" "), segments, dx: 0,
        ids: sorted.map((n) => n.p.id) });
    }
    for (const { parents, children, x, lane } of links) {
      const [a, b] = parents;
      const far = b && Math.abs(a.x - b.x) > pairStep + 1;
      const y = a.y + (far ? sign * (reverse ? 151 : 108) : 0);
      const segments: { id: string; d: string }[] = [];
      if (b) {
        hearts.push({ x, y });
        for (const p of parents)
          segments.push({
            id: p.p.id,
            d: far
              ? "M" +
                p.x +
                " " +
                p.y +
                " V" +
                (y - sign * 12) +
                " Q" +
                p.x +
                " " +
                y +
                " " +
                (p.x + Math.sign(x - p.x) * 12) +
                " " +
                y +
                " H" +
                x
              : "M" + p.x + " " + p.y + " H" + x,
          });
      }
      if (children.length) {
        // Один непрерывный путь от ребёнка до союза родителей.
        // Для разных цветов в одной семье разводим пути в отдельные полосы.
        const channels = new Map<string, Node[]>();
        for (const n of children) {
          const key = colors.get(n.p.id) ?? "";
          if (!channels.has(key)) channels.set(key, []);
          channels.get(key)!.push(n);
        }
        const middle = x;
        let index = 0;
        for (const children of channels.values()) {
          const shift =
            (index++ - (channels.size - 1) / 2) *
            Math.min(7, 14 / Math.max(1, channels.size - 1));
          const x = middle + shift;
          // Leave the rounded elbow above the portrait, including in reversed trees.
          const track =
            a.y + sign * ((reverse ? 161 : 111) + 16 * lane + shift);
          const only = children.length === 1 ? children[0] : undefined;
          // Within the flat top of a card, enter vertically instead of jogging to the centre.
          const straight =
            channels.size === 1 && only && Math.abs(only.x - x) <= 72;
          const xs = children.map((n) => n.x);
          // Bend the two outer elbows; interior joins remain connected to the bus.
          const lo = Math.min(x, ...xs),
            hi = Math.max(x, ...xs);
          const stops = [...new Set([x, ...xs])].sort((a, b) => a - b);
          const radius = (pos: number) => {
            if (stops.length < 2 || straight) return 0;
            if (pos === lo) return Math.min(14, (stops[1] - lo) / 2);
            if (pos === hi)
              return -Math.min(14, (hi - stops[stops.length - 2]) / 2);
            return 0;
          };
          let d = "M" + x + " " + y;
          if (straight) d += " V" + only.y;
          else {
            const r = radius(x);
            d += " V" + (track - sign * Math.abs(r));
            if (r) d += " Q" + x + " " + track + " " + (x + r) + " " + track;
            d +=
              " M" + (lo + radius(lo)) + " " + track + " H" + (hi + radius(hi));
          }
          segments.push({ id: children[0].p.id, d });
          if (!straight)
            for (const child of children) {
              const r = radius(child.x);
              let leg = "M" + (child.x + r) + " " + track;
              if (r)
                leg +=
                  " Q" +
                  child.x +
                  " " +
                  track +
                  " " +
                  child.x +
                  " " +
                  (track + sign * Math.abs(r));
              segments.push({ id: child.p.id, d: leg + " V" + child.y });
            }
        }
      }
      lines.push({
        path: segments.map((s) => s.d).join(" "),
        segments,
        dx: 0,
        ids: [...parents, ...children].map((n) => n.p.id),
      });
    }
    return {
      nodes: nodes.map((n) => ({ ...n })),
      intersections: tracks.reduce(
        (acc, a, i) =>
          acc +
          tracks.slice(i + 1).reduce((sum, b) => sum + crossings(a, b), 0),
        0,
      ),
      lines,
      hearts,
      width: nodes.length ? right - left + size : size,
      height: last + size,
      count: layers.length,
    };
  }
}
// Crossing count is the number of inverted pairs of parent-child links.
// Swapping adjacent families or reversing partners only changes comparisons
// between those two groups (or within one group). Cache those comparisons.
function orderBranches(
  layers: Group[][],
  families: { parents: Node[]; children: Node[] }[],
  trial: number,
  side: (node: Node) => number,
) {
  const groups = layers.flat();
  const owner = new Map<Node, number>();
  const stride = groups.length + 1;
  groups.forEach((g, i) => g.nodes.forEach((n) => owner.set(n, i)));
  const pairs = new Map<number, number>();
  const sign: number[] = [],
    weights: number[][] = [];
  function variable(a: Node, b: Node, x = a.offset, y = b.offset) {
    const i = owner.get(a)!,
      j = owner.get(b)!;
    const direction = i === j ? Math.sign(y - x) : Math.sign(j - i);
    if (!direction) return 0;
    const key = Math.min(i, j) * stride + Math.max(i, j);
    if (!pairs.has(key)) {
      pairs.set(key, sign.length + 1);
      sign.push(1);
      weights.push([]);
    }
    return pairs.get(key)! * direction;
  }
  const links = families.flatMap((f) =>
    f.children.map((child) => ({
      parent: f.parents[0],
      slot: mean(f.parents.map((n) => n.offset)),
      child,
    })),
  );
  if (links.length > 500) return;
  for (let i = 0; i < links.length; i++) {
    const a = links[i];
    for (let j = 0; j < i; j++) {
      const b = links[j];
      if (a.parent.y !== b.parent.y || a.child.y !== b.child.y) continue;
      const u = variable(a.parent, b.parent, a.slot, b.slot),
        v = variable(a.child, b.child);
      if (!u || !v) continue;
      weights[Math.abs(u) - 1].push(Math.sign(u) * v);
      weights[Math.abs(v) - 1].push(Math.sign(v) * u);
    }
  }
  let seed = 812 * trial;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const moves = layers.flatMap((row) => row.map((_, i) => ({ row, i })));
  let cost = 0,
    best = 0;
  let order = layers.map((row) => row.slice()),
    state = sign.slice();
  if (weights.every((list) => list.every((k) => k > 0))) return;
  const steps = Math.min(100000, 1200 * moves.length);
  for (let step = 0; step < steps; step++) {
    const { row, i } = moves[Math.floor(random() * moves.length)];
    const a = row[i],
      j =
        i + 1 < row.length && (a.nodes.length === 1 || random() < 0.65)
          ? i + 1
          : i;
    const b = row[j];
    if (
      i === j &&
      (a.nodes.length !== 2 || side(a.nodes[0]) !== side(a.nodes[1]))
    )
      continue;
    const m = owner.get(a.nodes[0])!,
      n = owner.get(b.nodes[0])!;
    const id = (pairs.get(Math.min(m, n) * stride + Math.max(m, n)) ?? 0) - 1;
    let delta = 0;
    if (id >= 0)
      for (const v of weights[id])
        delta += sign[id] * sign[Math.abs(v) - 1] * Math.sign(v);
    const temp =
      (trial % 2 ? 1.4 : 0.65) * (1 - (step % (steps / 4)) / (steps / 4));
    if (delta > 0 && random() >= Math.exp(-delta / temp)) continue;
    if (id >= 0) sign[id] *= -1;
    row[i] = b;
    row[j] = a;
    cost += delta;
    if (cost < best) {
      best = cost;
      order = layers.map((row) => row.slice());
      state = sign.slice();
    }
  }
  layers.forEach((row, i) => row.splice(0, row.length, ...order[i]));
  groups.forEach((g, i) => {
    const k = pairs.get(i * stride + i);
    if (k && state[k - 1] < 0) g.nodes.reverse();
  });
}
