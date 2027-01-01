import { describe, expect, it } from 'vitest';
import type { Adjacency } from './graph';
import { computeDepths, selectVisible } from './depth';

function graph(edges: [string, string][]): Adjacency {
  const adj: Adjacency = new Map();
  for (const [a, b] of edges) {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  }
  return adj;
}

// a - b - c - d - e, plus a - x
const chain = graph([
  ['a', 'b'],
  ['b', 'c'],
  ['c', 'd'],
  ['d', 'e'],
  ['a', 'x'],
]);

describe('computeDepths', () => {
  it('measures shortest distances from the focus', () => {
    const depths = computeDepths(chain, 'a', 3);
    expect(Object.fromEntries(depths)).toEqual({ a: 0, b: 1, x: 1, c: 2, d: 3 });
  });

  it('uses the shortest path when there are several', () => {
    const adj = graph([
      ['a', 'b'],
      ['b', 'c'],
      ['a', 'c'],
    ]);
    expect(computeDepths(adj, 'a', 3).get('c')).toBe(1);
  });

  it('recomputes from a new focus', () => {
    const depths = computeDepths(chain, 'c', 3);
    expect(Object.fromEntries(depths)).toEqual({ c: 0, b: 1, d: 1, a: 2, e: 2, x: 3 });
  });

  it('returns only the focus for an isolated node and nothing for an unknown one', () => {
    const adj = graph([['a', 'b']]);
    adj.set('lonely', new Set());
    expect([...computeDepths(adj, 'lonely', 3)]).toEqual([['lonely', 0]]);
    expect(computeDepths(adj, 'missing', 3).size).toBe(0);
  });
});

describe('selectVisible', () => {
  it('shows three levels when the view is small', () => {
    const v = selectVisible(chain, 'a');
    expect(v.shownDepth).toBe(3);
    expect(v.counts).toEqual([1, 2, 1, 1]);
    expect(v.labelDepth2).toBe(true);
  });

  it('hides the third level when the view gets crowded', () => {
    // focus -> 5 hubs -> 5 children each -> 10 grandchildren each = 1 + 5 + 25 + 250
    const edges: [string, string][] = [];
    for (let i = 0; i < 5; i++) {
      edges.push(['f', `h${i}`]);
      for (let j = 0; j < 5; j++) {
        edges.push([`h${i}`, `c${i}-${j}`]);
        for (let k = 0; k < 10; k++) edges.push([`c${i}-${j}`, `g${i}-${j}-${k}`]);
      }
    }
    const v = selectVisible(graph(edges), 'f');
    expect(v.shownDepth).toBe(2);
    expect(v.depths.size).toBe(31);
    expect([...v.depths.values()].every((d) => d <= 2)).toBe(true);
    expect(v.counts[3]).toBe(0);
  });

  it('drops second-level labels when there are many second-level nodes', () => {
    const edges: [string, string][] = [['f', 'h']];
    for (let i = 0; i < 60; i++) edges.push(['h', `c${i}`]);
    expect(selectVisible(graph(edges), 'f').labelDepth2).toBe(false);
  });
});
