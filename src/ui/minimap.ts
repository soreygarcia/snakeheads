import type { Point } from '../graph/layout';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, className?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (className) el.setAttribute('class', className);
  return el;
}

export interface MinimapProfile {
  id: string;
  name: string;
  color?: string;
}

export interface MinimapView {
  focus: string;
  /** The profiles drawn in the main view now. */
  inView: Set<string>;
  /** Profiles focused before, most recent first. */
  trail: string[];
}

/**
 * The whole map in miniature, in a corner of the stage: every profile as a dot in
 * its category's color, what the main view draws now lit up, the focus ringed and
 * the way here as a faint line. Choosing a dot focuses that profile.
 */
export class Minimap {
  readonly el: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly links: SVGPathElement;
  private readonly trail: SVGPolylineElement;
  private readonly nodeLayer: SVGGElement;
  private readonly ring: SVGCircleElement;
  private dots = new Map<string, SVGCircleElement>();
  private positions = new Map<string, Point>();
  private names = new Map<string, string>();
  private scale = 1;

  constructor(private readonly onPick: (id: string) => void) {
    this.el = document.createElement('div');
    this.el.className = 'minimap floating';
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', t('Overview of the whole map', 'Vista de todo el mapa'));
    this.el.hidden = true;
    this.svg = svgEl('svg', 'minimap-svg');
    this.svg.setAttribute('aria-hidden', 'true');
    this.links = svgEl('path', 'minimap-links');
    this.trail = svgEl('polyline', 'minimap-trail');
    this.nodeLayer = svgEl('g', 'minimap-nodes');
    this.ring = svgEl('circle', 'minimap-focus');
    this.svg.append(this.links, this.trail, this.nodeLayer, this.ring);
    const title = document.createElement('p');
    title.className = 'minimap-title';
    title.textContent = t('Whole map', 'Todo el mapa');
    this.el.append(title, this.svg);
    this.svg.addEventListener('click', (event) => {
      const id = this.nearest(event);
      if (id) this.onPick(id);
    });
    this.svg.addEventListener('pointermove', (event) => {
      const id = this.nearest(event);
      this.svg.style.cursor = id ? 'pointer' : '';
      const name = id ? this.names.get(id) ?? '' : '';
      if (this.svg.dataset.hover !== name) {
        this.svg.dataset.hover = name;
        title.textContent = name || t('Whole map', 'Todo el mapa');
      }
    });
    this.svg.addEventListener('pointerleave', () => {
      this.svg.dataset.hover = '';
      title.textContent = t('Whole map', 'Todo el mapa');
    });
  }

  /** Draw the map: its profiles at the given places, and its connections. */
  setMap(profiles: MinimapProfile[], links: [string, string][], positions: Map<string, Point>): void {
    this.positions = positions;
    this.names = new Map(profiles.map((c) => [c.id, c.name]));
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of positions.values()) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    if (!Number.isFinite(x0)) [x0, y0, x1, y1] = [-1, -1, 1, 1];
    const pad = 12;
    const w = Math.max(x1 - x0, 40) + pad * 2;
    const h = Math.max(y1 - y0, 40) + pad * 2;
    this.scale = w / 200;
    this.svg.setAttribute('viewBox', `${(x0 - pad).toFixed(1)} ${(y0 - pad).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    this.svg.style.setProperty('--k', this.scale.toFixed(3));
    // A wide map gets a wide box, a tall one a taller box (within limits).
    this.svg.style.aspectRatio = String(Math.min(2, Math.max(1, w / h)));

    let d = '';
    for (const [a, b] of links) {
      const p = positions.get(a);
      const q = positions.get(b);
      if (p && q) d += `M${p.x.toFixed(1)},${p.y.toFixed(1)}L${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    }
    this.links.setAttribute('d', d);

    const next = new Map<string, SVGCircleElement>();
    for (const c of profiles) {
      const p = positions.get(c.id);
      if (!p) continue;
      const dot = this.dots.get(c.id) ?? svgEl('circle', 'minimap-dot');
      dot.setAttribute('cx', p.x.toFixed(1));
      dot.setAttribute('cy', p.y.toFixed(1));
      dot.setAttribute('r', (2.6 * Math.max(1, this.scale)).toFixed(2));
      if (c.color) dot.style.setProperty('--cat', c.color);
      else dot.style.removeProperty('--cat');
      next.set(c.id, dot);
    }
    for (const [id, dot] of this.dots) if (!next.has(id)) dot.remove();
    this.dots = next;
    this.nodeLayer.replaceChildren(...next.values());
  }

  /** Light up what the main view draws, ring the focus, draw the way here. */
  update(view: MinimapView): void {
    for (const [id, dot] of this.dots) dot.classList.toggle('in-view', view.inView.has(id));
    const focus = this.positions.get(view.focus);
    this.ring.toggleAttribute('hidden', !focus);
    if (focus) {
      this.ring.setAttribute('cx', focus.x.toFixed(1));
      this.ring.setAttribute('cy', focus.y.toFixed(1));
      this.ring.setAttribute('r', (6 * Math.max(1, this.scale)).toFixed(2));
    }
    const points = [view.focus, ...view.trail]
      .map((id) => this.positions.get(id))
      .filter((p): p is Point => !!p)
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    this.trail.setAttribute('points', points.length > 1 ? points.join(' ') : '');
  }

  /** The profile nearest to the pointer, if it's close enough to mean it. */
  private nearest(event: MouseEvent): string | undefined {
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return undefined;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    let best: string | undefined;
    let bestD = 12 * this.scale;
    for (const [id, p] of this.positions) {
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  }
}
