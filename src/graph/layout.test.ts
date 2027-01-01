import { describe, expect, it } from 'vitest';
import type { Adjacency } from './graph';
import { selectVisible } from './depth';
import { computeLayout, placeOutside } from './layout';

function star(center: string, leaves: string[], adj: Adjacency = new Map()): Adjacency {
  for (const id of [center, ...leaves]) if (!adj.has(id)) adj.set(id, new Set());
  for (const leaf of leaves) {
    adj.get(center)!.add(leaf);
    adj.get(leaf)!.add(center);
  }
  return adj;
}

const adj = star('root', ['a', 'b', 'c', 'd']);
star('a', ['a1', 'a2', 'a3'], adj);
star('b', ['b1'], adj);
star('a1', ['a1x', 'a1y'], adj);

describe('computeLayout', () => {
  it('puts the focus at the centre and every visible node somewhere finite', () => {
    const { depths } = selectVisible(adj, 'root');
    const layout = computeLayout('root', depths, adj);
    expect(layout.positions.get('root')).toEqual({ x: 0, y: 0 });
    for (const id of depths.keys()) {
      const p = layout.positions.get(id)!;
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    }
  });

  it('places deeper nodes further out', () => {
    const { depths } = selectVisible(adj, 'root');
    const { positions } = computeLayout('root', depths, adj);
    const dist = (id: string) => Math.hypot(positions.get(id)!.x, positions.get(id)!.y);
    expect(dist('a1')).toBeGreaterThan(dist('a') + 50);
    expect(dist('a1x')).toBeGreaterThan(dist('a1') + 50);
  });

  it('keeps nodes from overlapping', () => {
    const { depths } = selectVisible(adj, 'root');
    const { positions } = computeLayout('root', depths, adj);
    const ids = [...depths.keys()];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const p = positions.get(ids[i])!;
        const q = positions.get(ids[j])!;
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(10);
      }
    }
  });

  it('keeps orientation: the previous focus ends up on the side you came from', () => {
    const first = computeLayout('root', selectVisible(adj, 'root').depths, adj);
    const a = first.positions.get('a')!;
    const second = computeLayout('a', selectVisible(adj, 'a').depths, adj, first.positions);
    const root = second.positions.get('root')!;
    // "root" was in the opposite direction of "a" before the move.
    const before = Math.atan2(-a.y, -a.x);
    const after = Math.atan2(root.y, root.x);
    const diff = Math.abs(Math.atan2(Math.sin(before - after), Math.cos(before - after)));
    expect(diff).toBeLessThan(Math.PI / 4);
  });

  it('is deterministic', () => {
    const { depths } = selectVisible(adj, 'root');
    const one = computeLayout('root', depths, adj);
    const two = computeLayout('root', depths, adj);
    expect([...one.positions]).toEqual([...two.positions]);
  });

  it('handles a focus without connections', () => {
    const lonely: Adjacency = new Map([['x', new Set()]]);
    const layout = computeLayout('x', selectVisible(lonely, 'x').depths, lonely);
    expect([...layout.positions]).toEqual([['x', { x: 0, y: 0 }]]);
  });
});

describe('placeOutside', () => {
  const adjacency = new Map<string, Set<string>>([
    ['f', new Set(['r'])],
    ['r', new Set(['f', 'x'])],
    ['l', new Set()],
    ['x', new Set(['r'])],
    ['y', new Set()],
    ['z', new Set()],
  ]);
  const positions = new Map([
    ['f', { x: 0, y: 0 }],
    ['r', { x: 200, y: 0 }],
    ['l', { x: -200, y: 0 }],
  ]);

  it('puts them outside what is drawn, next to what they connect to', () => {
    const placed = placeOutside(['x', 'y', 'z'], positions, adjacency);
    // x follows r, on the right, outside everything drawn.
    expect(Math.hypot(placed.get('x')!.x, placed.get('x')!.y)).toBeGreaterThan(300);
    expect(placed.get('x')!.x).toBeGreaterThan(250);
    expect(Math.abs(placed.get('x')!.y)).toBeLessThan(60);
    // y and z are connected to nothing: nearer, in the empty space above or below, apart.
    for (const id of ['y', 'z']) {
      const p = placed.get(id)!;
      expect(Math.hypot(p.x, p.y)).toBeGreaterThan(200);
      expect(Math.abs(p.y)).toBeGreaterThan(150);
    }
    expect(Math.hypot(placed.get('y')!.x - placed.get('z')!.x, placed.get('y')!.y - placed.get('z')!.y)).toBeGreaterThan(40);
  });

  it('keeps every pair apart, even when there are many', () => {
    const many = Array.from({ length: 80 }, (_, i) => `n${i}`);
    const placed = [...placeOutside(many, positions, adjacency).values()];
    expect(placed).toHaveLength(80);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(Math.hypot(placed[i].x - placed[j].x, placed[i].y - placed[j].y)).toBeGreaterThan(40);
      }
    }
  });

  it('places nothing when there is nothing to place', () => {
    expect(placeOutside([], positions, adjacency).size).toBe(0);
  });
});

describe('sectors', () => {
  // f is connected to six concepts: a, b, c in one category, x, y in another, z in none.
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
  };
  for (const id of ['a', 'x', 'b', 'z', 'c', 'y']) link('f', id);
  const cat: Record<string, string | null> = { a: 'one', b: 'one', c: 'one', x: 'two', y: 'two', z: null };
  const depths = new Map([['f', 0], ['a', 1], ['x', 1], ['b', 1], ['z', 1], ['c', 1], ['y', 1]]);

  it('puts each category side by side, in a slice of its own', () => {
    const layout = computeLayout('f', depths, adjacency, undefined, { categoryOf: (id) => cat[id] ?? null });
    const sectors = layout.sectors!;
    expect(sectors.map((s) => s.category).sort()).toEqual(['one', 'two']);
    const inside = (id: string, key: string) => {
      const s = sectors.find((x) => x.category === key)!;
      const p = layout.positions.get(id)!;
      let a = Math.atan2(p.y, p.x);
      while (a < s.start) a += Math.PI * 2;
      return a <= s.end;
    };
    for (const id of ['a', 'b', 'c']) expect(inside(id, 'one')).toBe(true);
    for (const id of ['x', 'y']) expect(inside(id, 'two')).toBe(true);
    for (const id of ['x', 'y', 'z']) expect(inside(id, 'one')).toBe(false);
  });

  it('has no slices with one category or without categoryOf', () => {
    expect(computeLayout('f', depths, adjacency).sectors).toBeUndefined();
    expect(computeLayout('f', depths, adjacency, undefined, { categoryOf: () => 'one' }).sectors).toBeUndefined();
  });
});

