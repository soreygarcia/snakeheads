import type { Adjacency } from './graph';

/** Breadth-first distances from `focusId`, up to and including `maxDepth`. */
export function computeDepths(adjacency: Adjacency, focusId: string, maxDepth: number): Map<string, number> {
  const depths = new Map<string, number>();
  if (!adjacency.has(focusId)) return depths;
  depths.set(focusId, 0);
  let frontier = [focusId];
  for (let d = 1; d <= maxDepth && frontier.length; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const nb of adjacency.get(id) ?? []) {
        if (!depths.has(nb)) {
          depths.set(nb, d);
          next.push(nb);
        }
      }
    }
    frontier = next;
  }
  return depths;
}

export interface VisibilityOptions {
  /** Deepest level ever drawn. */
  maxDepth: number;
  /** If more than this many nodes would be drawn, the outermost level (3) is dropped. */
  crowdLimit: number;
  /** Second-degree labels are shown only when there are at most this many of them. */
  depth2LabelLimit: number;
}

export const DEFAULT_VISIBILITY: VisibilityOptions = {
  maxDepth: 3,
  crowdLimit: 140,
  depth2LabelLimit: 36,
};

export interface Visibility {
  /** Visible node id → depth (0 = focus). Insertion order is breadth-first order. */
  depths: Map<string, number>;
  /** Deepest level actually drawn (≤ maxDepth). */
  shownDepth: number;
  /** Number of nodes at each depth, index = depth. */
  counts: number[];
  /** Whether second-degree nodes get text labels (otherwise only on hover). */
  labelDepth2: boolean;
}

/** Decide which nodes to draw around the focus, trimming the outer ring if the view gets crowded. */
export function selectVisible(
  adjacency: Adjacency,
  focusId: string,
  options: VisibilityOptions = DEFAULT_VISIBILITY,
): Visibility {
  const all = computeDepths(adjacency, focusId, options.maxDepth);
  const counts = new Array(options.maxDepth + 1).fill(0);
  for (const d of all.values()) counts[d]++;

  let shownDepth = options.maxDepth;
  let total = all.size;
  while (shownDepth > 2 && total > options.crowdLimit) {
    total -= counts[shownDepth];
    shownDepth--;
  }

  const depths =
    shownDepth === options.maxDepth ? all : new Map([...all].filter(([, d]) => d <= shownDepth));
  for (let d = shownDepth + 1; d < counts.length; d++) counts[d] = 0;

  return {
    depths,
    shownDepth,
    counts,
    labelDepth2: counts[2] <= options.depth2LabelLimit,
  };
}
