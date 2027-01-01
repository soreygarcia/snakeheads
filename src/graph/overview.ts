import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import type { Point } from './layout';

interface OverviewNode extends SimulationNodeDatum {
  id: string;
}

/**
 * A layout of the whole map at once, for an overview: connected concepts pull
 * together, all of them push apart a little, and the unconnected ones stay near.
 * The same map gives the same picture; with `previous`, concepts keep where they
 * were and only the new ones find a place, so editing doesn't reshuffle it.
 */
export function overviewLayout(
  ids: string[],
  links: [string, string][],
  previous?: Map<string, Point>,
): Map<string, Point> {
  const known = new Set(ids);
  const nodes: OverviewNode[] = ids.map((id) => {
    const p = previous?.get(id);
    return p ? { id, x: p.x, y: p.y } : { id };
  });
  const edges = links.filter(([a, b]) => known.has(a) && known.has(b) && a !== b).map(([source, target]) => ({ source, target }));
  const settled = !!previous && nodes.every((n) => n.x !== undefined);
  const sim = forceSimulation(nodes)
    .force('link', forceLink<OverviewNode, { source: string; target: string }>(edges).id((n) => n.id).distance(28).strength(0.7))
    .force('charge', forceManyBody().strength(-34).distanceMax(400))
    .force('x', forceX(0).strength(0.06))
    .force('y', forceY(0).strength(0.06))
    .force('collide', forceCollide(5))
    .stop();
  // A map seen before only needs settling; a new one, the whole run.
  if (previous) sim.alpha(settled ? 0.05 : 0.3);
  const ticks = settled ? 20 : nodes.length > 1500 ? 120 : 240;
  for (let i = 0; i < ticks; i++) sim.tick();
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}
