import {
  forceCollide,
  forceRadial,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from 'd3-force';
import type { Adjacency } from './graph';

/**
 * Focus-centred radial layout.
 *
 * The focus sits at (0, 0). Each depth lives on its own ring. Every first-degree
 * node owns a wedge of the circle; its second-degree "children" fan out inside that
 * wedge, and third-degree nodes inside their parent's sub-wedge. Wedges are sized by
 * how much room their subtree needs, so busy branches get more space.
 *
 * Angles are seeded from the previous layout (relative to the new focus), so when
 * the focus moves the picture keeps its orientation: the node you came from ends up
 * on the side you came from. A short d3-force pass then resolves any overlaps.
 */

export interface Point {
  x: number;
  y: number;
}

/** The slice of the circle a category's concepts (and what hangs off them) take. */
export interface Sector {
  category: string;
  /** Angles in radians, start < end (end may pass π). */
  start: number;
  end: number;
  /** How far out the slice reaches. */
  outer: number;
}

export interface Layout {
  positions: Map<string, Point>;
  /** Ring radius per depth (index = depth). */
  radii: number[];
  /** With categoryOf: one slice per category in the first ring, when there are several. */
  sectors?: Sector[];
}

const TAU = Math.PI * 2;
/** Minimum arc length between neighbours on the same ring, per depth. */
const SPACING_LABELED = [0, 78, 40, 20];
const SPACING_COMPACT = [0, 78, 18, 14];
const MIN_R1 = 170;
const RING_GAP = [0, 0, 150, 115];
/** First-degree ring is split in two staggered rings above this many nodes. */
const STAGGER_FROM = 14;
const STAGGER_OFFSET = 70;
/** Children use up to this much more angle than strictly needed, so branches breathe. */
const SPREAD = 1.6;
const COLLIDE = [46, 26, 14, 7];

function normalize(a: number): number {
  a = a % TAU;
  if (a > Math.PI) a -= TAU;
  if (a <= -Math.PI) a += TAU;
  return a;
}

function angleDiff(a: number, b: number): number {
  return normalize(a - b);
}

function circularMean(angles: number[]): number {
  let s = 0;
  let c = 0;
  for (const a of angles) {
    s += Math.sin(a);
    c += Math.cos(a);
  }
  return Math.atan2(s, c);
}

/** The widest empty arc between the given angles: its middle and its width. */
function largestGap(angles: number[]): { middle: number; width: number } {
  if (angles.length === 0) return { middle: -Math.PI / 2, width: TAU };
  const sorted = angles.map((a) => (normalize(a) + TAU) % TAU).sort((a, b) => a - b);
  let width = 0;
  let middle = sorted[0] + Math.PI;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU;
    if (b - a > width) {
      width = b - a;
      middle = a + (b - a) / 2;
    }
  }
  return { middle: normalize(middle), width };
}

/** Middle of the widest empty arc between the given angles. */
function largestGapMiddle(angles: number[]): number {
  if (angles.length === 0) return -Math.PI / 2;
  const sorted = angles.map((a) => (normalize(a) + TAU) % TAU).sort((a, b) => a - b);
  let best = 0;
  let mid = sorted[0] + Math.PI;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU;
    if (b - a > best) {
      best = b - a;
      mid = a + (b - a) / 2;
    }
  }
  return normalize(mid);
}

interface SimNode extends SimulationNodeDatum {
  id: string;
  depth: number;
  ring: number;
  ax: number;
  ay: number;
}

export interface LayoutOptions {
  /** When second-degree nodes have no labels they can sit much closer together. */
  labelDepth2?: boolean;
  /**
   * Second-degree nodes need as much room as first-degree ones: they are the
   * focus's connections, drawn behind a node per category (see groupByCategory).
   */
  roomyDepth2?: boolean;
  /**
   * The category of each concept: the first ring is then ordered by category, so each
   * one takes a slice of the circle (returned as sectors). Null for none.
   */
  categoryOf?: (id: string) => string | null;
}

export function computeLayout(
  focusId: string,
  depths: Map<string, number>,
  adjacency: Adjacency,
  previous?: Map<string, Point>,
  options: LayoutOptions = {},
): Layout {
  const SPACING = options.roomyDepth2
    ? [0, SPACING_LABELED[1], SPACING_LABELED[1], SPACING_LABELED[3]]
    : options.labelDepth2 === false
      ? SPACING_COMPACT
      : SPACING_LABELED;
  const positions = new Map<string, Point>([[focusId, { x: 0, y: 0 }]]);
  const levels: string[][] = [];
  for (const [id, d] of depths) (levels[d] ??= []).push(id);
  const maxDepth = levels.length - 1;
  const d1 = levels[1] ?? [];
  if (d1.length === 0) return { positions, radii: [0] };

  const neighborsAt = (id: string, depth: number) =>
    [...(adjacency.get(id) ?? [])].filter((nb) => depths.get(nb) === depth);

  // --- 1. Seed angles from the previous layout, relative to the new focus. ---
  const seed = new Map<string, number>();
  const origin = previous?.get(focusId);
  if (previous && origin) {
    for (const id of depths.keys()) {
      if (id === focusId) continue;
      const p = previous.get(id);
      if (!p) continue;
      const dx = p.x - origin.x;
      const dy = p.y - origin.y;
      if (dx * dx + dy * dy > 1) seed.set(id, Math.atan2(dy, dx));
    }
  }

  const anyKnown = d1.some((id) => seed.has(id));
  if (!anyKnown) {
    d1.forEach((id, i) => seed.set(id, -Math.PI / 2 + (i * TAU) / d1.length));
  } else {
    for (const id of d1) {
      if (seed.has(id)) continue;
      const hints = [...(adjacency.get(id) ?? [])]
        .filter((nb) => nb !== focusId && depths.has(nb) && seed.has(nb))
        .map((nb) => seed.get(nb)!);
      const placed = d1.filter((x) => seed.has(x)).map((x) => seed.get(x)!);
      seed.set(id, hints.length ? circularMean(hints) : largestGapMiddle(placed));
    }
  }
  let ring1 = d1
    .map((id, i) => ({ id, i }))
    .sort((a, b) => seed.get(a.id)! - seed.get(b.id)! || a.i - b.i)
    .map((x) => x.id);
  // By category: each one where its concepts mostly were, so the picture keeps its
  // orientation, and its concepts side by side in the order they had.
  const categoryOf = options.categoryOf;
  const groups = new Map<string, string[]>();
  if (categoryOf) {
    for (const id of ring1) {
      const key = categoryOf(id) ?? '';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(id);
    }
    if (groups.size > 1) {
      const centre = new Map([...groups].map(([key, ids]) => [key, circularMean(ids.map((id) => seed.get(id)!))]));
      ring1 = [...groups.keys()]
        .sort((a, b) => centre.get(a)! - centre.get(b)! || a.localeCompare(b))
        .flatMap((key) => groups.get(key)!.sort((a, b) => angleDiff(seed.get(a)!, centre.get(key)!) - angleDiff(seed.get(b)!, centre.get(key)!)));
    }
  }

  // --- 2. Give every deeper node a parent one level up (the closest by angle). ---
  const children = new Map<string, string[]>();
  for (let d = 2; d <= maxDepth; d++) {
    for (const id of levels[d] ?? []) {
      const candidates = neighborsAt(id, d - 1);
      const s = seed.get(id);
      let parent = candidates[0];
      let best = Infinity;
      for (const c of candidates) {
        const score =
          s !== undefined ? Math.abs(angleDiff(seed.get(c)!, s)) : (children.get(c)?.length ?? 0);
        if (score < best) {
          best = score;
          parent = c;
        }
      }
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(id);
      if (s === undefined) seed.set(id, seed.get(parent)!);
    }
  }
  for (const [parent, list] of children) {
    const pa = seed.get(parent)!;
    const order = new Map(list.map((id, i) => [id, i]));
    list.sort(
      (a, b) =>
        angleDiff(seed.get(a)!, pa) - angleDiff(seed.get(b)!, pa) || order.get(a)! - order.get(b)!,
    );
  }

  // --- 3. Ring radii: big enough that every ring has room for its nodes. ---
  const n1 = d1.length;
  const stagger = n1 > STAGGER_FROM;
  const radii = [0, Math.max(MIN_R1, (n1 * SPACING[1]) / (stagger ? TAU : Math.PI))];
  for (let d = 2; d <= maxDepth; d++) {
    const n = levels[d]?.length ?? 0;
    const prev = radii[d - 1] + (d === 2 && stagger ? STAGGER_OFFSET : 0);
    radii[d] = Math.max(prev + RING_GAP[d], (n * SPACING[d]) / Math.PI);
  }

  // Angular room (in radians) a node and its subtree need, measured on their own rings.
  const need = new Map<string, number>();
  const computeNeed = (id: string, d: number): number => {
    const kids = children.get(id) ?? [];
    const value = Math.max(
      SPACING[d] / radii[d],
      kids.reduce((sum, c) => sum + computeNeed(c, d + 1), 0),
    );
    need.set(id, value);
    return value;
  };
  const kidsNeed = (id: string) =>
    (children.get(id) ?? []).reduce((sum, c) => sum + computeNeed(c, 2), 0);

  let branchNeed = ring1.map(kidsNeed);
  let totalNeed = branchNeed.reduce((a, b) => a + b, 0);
  // Half of the circle is shared out by need (the other half evenly), so each branch is
  // guaranteed π·need/Σneed. If the outer rings can't fit in that, grow them.
  if (totalNeed > Math.PI) {
    const k = totalNeed / Math.PI;
    for (let d = 2; d <= maxDepth; d++) radii[d] *= k;
    need.clear();
    branchNeed = ring1.map(kidsNeed);
    totalNeed = branchNeed.reduce((a, b) => a + b, 0);
  }

  // --- 4. Allocate first-degree wedges, rotated to best match the seeds. ---
  const span = new Map<string, number>();
  const angle = new Map<string, number>();
  ring1.forEach((id, i) => {
    const share = totalNeed > 0 ? 0.5 / n1 + (0.5 * branchNeed[i]) / totalNeed : 1 / n1;
    span.set(id, n1 === 1 ? TAU : TAU * share);
    need.set(id, branchNeed[i]);
  });
  let cursor = 0;
  const raw: number[] = [];
  for (const id of ring1) {
    raw.push(cursor + span.get(id)! / 2);
    cursor += span.get(id)!;
  }
  const offset = circularMean(ring1.map((id, i) => seed.get(id)! - raw[i]));
  ring1.forEach((id, i) => angle.set(id, normalize(raw[i] + offset)));

  // --- 5. Fan children out inside their parent's wedge. ---
  const place = (parent: string) => {
    const kids = children.get(parent);
    if (!kids?.length) return;
    const kidNeed = kids.reduce((s, c) => s + need.get(c)!, 0);
    const room = Math.min(span.get(parent)!, kidNeed * SPREAD);
    let a = angle.get(parent)! - room / 2;
    for (const c of kids) {
      const slice = (room * need.get(c)!) / kidNeed;
      span.set(c, slice);
      angle.set(c, normalize(a + slice / 2));
      a += slice;
      place(c);
    }
  };
  ring1.forEach(place);

  // The slices: from the first concept's wedge of a category to its last one's.
  let sectors: Sector[] | undefined;
  if (categoryOf && groups.size > 1) {
    const outer = radii[Math.min(maxDepth, 2)] + (maxDepth >= 2 ? 70 : 110);
    sectors = [];
    for (let i = 0; i < ring1.length; ) {
      const key = categoryOf(ring1[i]) ?? '';
      let j = i;
      while (j + 1 < ring1.length && (categoryOf(ring1[j + 1]) ?? '') === key) j++;
      const start = angle.get(ring1[i])! - span.get(ring1[i])! / 2;
      let end = angle.get(ring1[j])! + span.get(ring1[j])! / 2;
      while (end < start) end += TAU;
      if (key) sectors.push({ category: key, start, end, outer });
      i = j + 1;
    }
  }

  // --- 6. Positions, then a short relaxation pass to remove overlaps. ---
  const ringIndex = new Map(ring1.map((id, i) => [id, i]));
  const ringOf = (id: string, d: number) =>
    d === 1 && stagger && ringIndex.get(id)! % 2 === 1 ? radii[1] + STAGGER_OFFSET : radii[d];

  const simNodes: SimNode[] = [];
  for (const [id, d] of depths) {
    if (d === 0) {
      simNodes.push({ id, depth: 0, ring: 0, ax: 0, ay: 0, x: 0, y: 0, fx: 0, fy: 0 });
      continue;
    }
    const r = ringOf(id, d);
    const a = angle.get(id)!;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    simNodes.push({ id, depth: d, ring: r, ax: x, ay: y, x, y });
  }

  const sim = forceSimulation(simNodes)
    .force('ring', forceRadial<SimNode>((n) => n.ring, 0, 0).strength(0.7))
    .force('ax', forceX<SimNode>((n) => n.ax).strength(0.25))
    .force('ay', forceY<SimNode>((n) => n.ay).strength(0.25))
    .force('collide', forceCollide<SimNode>((n) => COLLIDE[n.depth]).strength(0.9).iterations(2))
    .stop();
  const ticks = simNodes.length > 400 ? 40 : 80;
  for (let i = 0; i < ticks; i++) sim.tick();

  for (const n of simNodes) positions.set(n.id, { x: n.x ?? 0, y: n.y ?? 0 });
  return { positions, radii, sectors };
}

/** Room between concepts placed outside the rings, along the circle. */
const OUTSIDE_SPACING = 48;
/** How far beyond the outermost drawn concept the extra circle goes. */
const OUTSIDE_GAP = 120;

/**
 * Place concepts that aren't near the focus (e.g. every concept of a category the
 * person picked in the key) on a circle outside everything already drawn: each one
 * at the angle of the drawn concepts it's connected to, the others spread over
 * the widest empty arc. They keep a minimum distance from each other along the
 * circle, which grows to fit them all.
 */
export function placeOutside(ids: string[], positions: Map<string, Point>, adjacency: Adjacency): Map<string, Point> {
  const placed = new Map<string, Point>();
  if (!ids.length) return placed;
  let reach = 0;
  for (const p of positions.values()) reach = Math.max(reach, Math.hypot(p.x, p.y));
  const radius = Math.max(reach + OUTSIDE_GAP, MIN_R1, (ids.length * OUTSIDE_SPACING) / TAU);
  const step = OUTSIDE_SPACING / radius;
  const angleOf = (p: Point) => Math.atan2(p.y, p.x);

  // Each one goes at the angle of what it's connected to: first the concepts already
  // drawn, then (round by round) the ones placed here, so a chain stays together.
  const angles = new Map<string, number>();
  for (const [id, p] of positions) if (p.x !== 0 || p.y !== 0) angles.set(id, angleOf(p));
  const anchored: { id: string; a: number }[] = [];
  let left = ids.filter((id) => !positions.has(id));
  for (let progress = true; progress && left.length; ) {
    progress = false;
    const next: string[] = [];
    const round: { id: string; a: number }[] = [];
    for (const id of left) {
      const near = [...(adjacency.get(id) ?? [])].map((nb) => angles.get(nb)).filter((x): x is number => x !== undefined);
      if (near.length) round.push({ id, a: circularMean(near) });
      else next.push(id);
    }
    for (const item of round) angles.set(item.id, item.a);
    anchored.push(...round);
    progress = round.length > 0;
    left = next;
  }
  // Concepts connected to nothing drawn: side by side in the widest empty arc around
  // the focus, nearer to it than the circle (there's nothing there to run into).
  const free = left;
  if (free.length) {
    const taken = [...angles.values()];
    const { middle, width } = largestGap(taken);
    const near = Math.max(MIN_R1 + 80, (free.length * OUTSIDE_SPACING) / Math.max(width * 0.8, 0.3));
    const r = Math.min(near, radius);
    const freeStep = OUTSIDE_SPACING / r;
    free.forEach((id, i) => {
      const a = middle + (i - (free.length - 1) / 2) * freeStep;
      placed.set(id, { x: Math.cos(a) * r, y: Math.sin(a) * r });
    });
  }

  // Keep them apart along the circle: push forward, then close the wrap backwards.
  const items = anchored.sort((x, y) => x.a - y.a);
  for (let i = 1; i < items.length; i++) items[i].a = Math.max(items[i].a, items[i - 1].a + step);
  const last = items.length - 1;
  if (last > 0 && items[last].a > items[0].a + TAU - step) {
    items[last].a = items[0].a + TAU - step;
    for (let i = last - 1; i > 0; i--) items[i].a = Math.min(items[i].a, items[i + 1].a - step);
  }
  for (const { id, a } of items) placed.set(id, { x: Math.cos(a) * radius, y: Math.sin(a) * radius });
  return placed;
}
