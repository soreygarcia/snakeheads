import { describe, expect, it } from 'vitest';
import { overviewLayout } from './overview';

describe('overviewLayout', () => {
  const ids = ['a', 'b', 'c', 'd', 'x', 'y', 'z'];
  const links: [string, string][] = [['a', 'b'], ['b', 'c'], ['c', 'a'], ['x', 'y'], ['y', 'z']];
  const dist = (m: Map<string, { x: number; y: number }>, p: string, q: string) =>
    Math.hypot(m.get(p)!.x - m.get(q)!.x, m.get(p)!.y - m.get(q)!.y);

  it('places every concept, connected ones nearer than the rest', () => {
    const at = overviewLayout(ids, links);
    expect(at.size).toBe(ids.length);
    expect(dist(at, 'a', 'b')).toBeLessThan(dist(at, 'a', 'z'));
    for (const p of at.values()) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
  });

  it('gives the same picture for the same map', () => {
    expect([...overviewLayout(ids, links)]).toEqual([...overviewLayout(ids, links)]);
  });

  it('keeps concepts where they were when the map changes a little', () => {
    const before = overviewLayout(ids, links);
    const after = overviewLayout([...ids, 'new'], [...links, ['new', 'a']], before);
    for (const id of ids) expect(dist(new Map([...before, ...[[`${id}'`, after.get(id)!] as const]]), id, `${id}'`)).toBeLessThan(40);
    expect(after.has('new')).toBe(true);
  });
});
