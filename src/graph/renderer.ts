import { select } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { timer, type Timer } from 'd3-timer';
import { easeCubicInOut } from 'd3-ease';
import { nodeName, type GraphIndex, type GraphNode } from './graph';
import type { Visibility } from './depth';
import type { Layout, Sector } from './layout';
import { pairKey as linkKey, type Post } from '../data/model';
import { pieSlices } from '../ui/pie';
import { leanOf, type Lean } from '../data/patterns';
import { formatDateTime, formatShortDate } from '../ui/format';
import { t } from '../i18n';

export interface RenderView {
  focusId: string;
  visibility: Visibility;
  layout: Layout;
  /** Profiles focused before, most recent first: marked, and the way between them drawn. */
  trail?: string[];
}

export interface RendererCallbacks {
  onSelect(id: string): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Each renderer's gradients get their own ids: several viewers can share a page. */
let rendererSeq = 0;
/** How far the glow reaches, in dot radii (plus a few pixels for tiny dots). */
const GLOW_REACH = 2.6;
/** Dot radius per depth. */
const RADIUS = [26, 16, 7, 3.5];
const DURATION = 720;
const MIN_SCALE = 0.15;
const MAX_SCALE = 3;

interface Geometry {
  x: number;
  y: number;
  r: number;
}

interface NodeRec {
  id: string;
  el: SVGGElement;
  /** A soft light behind the dot, in its category's color. */
  glow: SVGCircleElement;
  /** Where its label goes, chosen so it doesn't run into another one. */
  labelSide: LabelSide;
  hit: SVGCircleElement;
  /** The profile's picture inside the dot (focus and first ring). */
  photo: SVGImageElement;
  dot: SVGCircleElement;
  label: SVGTextElement;
  title: SVGTitleElement;
  depth: number;
  cur: Geometry;
  from: Geometry;
  to: Geometry;
  exiting: boolean;
  /** Under the name: when X was asked about it, so a paid request isn't repeated. */
  asked: SVGTextElement;
  /** The colors of its categories, when it has several. */
  pie: SVGGElement;
  askedRing: SVGCircleElement;
  /** Colored when following and followers are far apart. */
  leanRing: SVGCircleElement;
  /** Ripples while the app suggests highlighting it. */
  suggestRing: SVGCircleElement;
  /** Last label placement, to avoid redundant DOM writes. */
  labelKey: string;
}

interface LinkRec {
  el: SVGPathElement;
  a: string;
  b: string;
  exiting: boolean;
  /**
   * Between two profiles at the same distance from the focus, the connection closes
   * a loop: it's drawn as a curve bowing outwards instead of a line across the middle.
   */
  loop: boolean;
  /** Wider, invisible line that makes the connection easy to hover and click. */
  hit: SVGPathElement;
  /** Arrow heads: who follows whom, one at each followed end. */
  arrows: SVGPathElement;
  /** `a` follows `b`, and the other way round. */
  ab: boolean;
  ba: boolean;
}

/** How long the pointer rests on a profile before the rest steps back and it peeks. */
const PEEK_DELAY = 280;
/** At most this many profiles beyond the view shown around one. */
const PEEK_MAX = 10;

/** How far a loop bows out, as a share of the distance between its ends. */
const LOOP_BEND = 0.3;

/**
 * The shape of a connection: a straight line, or for a loop a curve bowing away from
 * the focus (sideways when its middle is right at the focus). Also its middle.
 */
function linkShape(a: { x: number; y: number }, b: { x: number; y: number }, loop: boolean): { d: string; mid: { x: number; y: number }; control: { x: number; y: number } } {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  if (!loop) return { d: `M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`, mid: { x: mx, y: my }, control: { x: mx, y: my } };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const out = Math.hypot(mx, my);
  // Outwards from the focus; across the chord when the middle is too near it.
  let nx = out > len * 0.15 ? mx / out : -(b.y - a.y) / len;
  let ny = out > len * 0.15 ? my / out : (b.x - a.x) / len;
  if (out <= len * 0.15 && nx * (a.x + b.x) + ny * (a.y + b.y) < 0) {
    nx = -nx;
    ny = -ny;
  }
  const cx = mx + nx * len * LOOP_BEND * 2;
  const cy = my + ny * len * LOOP_BEND * 2;
  return {
    d: `M${a.x.toFixed(1)},${a.y.toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
    // The curve's middle: halfway between the chord's middle and the control point.
    mid: { x: (mx + cx) / 2, y: (my + cy) / 2 },
    control: { x: cx, y: cy },
  };
}

/** An arrow head that touches the edge of `end`, coming from `from`. */
function arrowHead(from: { x: number; y: number }, end: Geometry, size: number): string {
  const len = Math.hypot(end.x - from.x, end.y - from.y);
  if (len < end.r + size) return '';
  const ux = (end.x - from.x) / len;
  const uy = (end.y - from.y) / len;
  const tip = { x: end.x - ux * (end.r + 2), y: end.y - uy * (end.r + 2) };
  const back = { x: tip.x - ux * size, y: tip.y - uy * size };
  const w = size * 0.5;
  return `M${tip.x.toFixed(1)},${tip.y.toFixed(1)}L${(back.x - uy * w).toFixed(1)},${(back.y + ux * w).toFixed(1)}L${(back.x + uy * w).toFixed(1)},${(back.y - ux * w).toFixed(1)}Z`;
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, className?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  if (className) el.setAttribute('class', className);
  return el;
}

interface LabelPlacement {
  lx: number;
  ly: number;
  anchor: 'start' | 'middle' | 'end';
  /** Vertical alignment: centered on ly, hanging below it, or sitting on it. */
  align: 'center' | 'below' | 'above';
}

const FONT_SIZE = [17, 13.5, 11.5, 11.5];
/** The date line under a name: letter size and the height it takes. */
const ASKED_SIZE = 12;
const ASKED_LINE = 15;

/** Where a label goes: away from the centre, or (when that's taken) a side of its own. */
type LabelSide = 'auto' | 'above' | 'below' | 'right' | 'left';
const OTHER_SIDES: LabelSide[] = ['above', 'below', 'right', 'left'];

/** Labels point away from the centre so they rarely overlap their neighbours. */
function placeLabelAt(x: number, y: number, r: number, focus: boolean, side: LabelSide = 'auto'): LabelPlacement {
  if (focus) return { lx: 0, ly: r + 8, anchor: 'middle', align: 'below' };
  if (side === 'above') return { lx: 0, ly: -(r + 6), anchor: 'middle', align: 'above' };
  if (side === 'below') return { lx: 0, ly: r + 4, anchor: 'middle', align: 'below' };
  if (side === 'right') return { lx: r + 6, ly: 0, anchor: 'start', align: 'center' };
  if (side === 'left') return { lx: -(r + 6), ly: 0, anchor: 'end', align: 'center' };
  const len = Math.hypot(x, y) || 1;
  const cos = x / len;
  const sin = y / len;
  const gap = r + 6;
  if (Math.abs(cos) > 0.3) return { lx: cos * gap, ly: sin * gap, anchor: cos > 0 ? 'start' : 'end', align: 'center' };
  if (sin > 0) return { lx: cos * gap, ly: r + 4, anchor: 'middle', align: 'below' };
  return { lx: cos * gap, ly: -(r + 6), anchor: 'middle', align: 'above' };
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Approximate screen box of a label (layout units), used to avoid overlaps. */
function labelBox(x: number, y: number, p: LabelPlacement, text: string, fontSize: number, second = ''): Box {
  const w = Math.max(text.length * fontSize, second.length * ASKED_SIZE) * 0.56;
  const more = second ? ASKED_LINE : 0;
  const ax = x + p.lx;
  const x0 = p.anchor === 'start' ? ax : p.anchor === 'end' ? ax - w : ax - w / 2;
  const ay = y + p.ly;
  const y0 = p.align === 'center' ? ay - fontSize * 0.6 - more / 2 : p.align === 'below' ? ay : ay - fontSize * 1.1 - more;
  return { x0: x0 - 3, y0: y0 - 2, x1: x0 + w + 3, y1: y0 + fontSize * 1.2 + more + 2 };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** X's small picture is 48 px; this one is 73 px, sharp enough for the map. */
export const largerPhoto = (url: string): string => url.replace(/_normal(\.\w+)$/, '_bigger$1');

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What was asked of X about this profile, and when. Empty when it only came as someone's follower. */
function askedText(p: GraphNode): string {
  if (p.post) return t(`Reposts: ${formatShortDate(p.post.repostsAt)}`, `Reposts: ${formatShortDate(p.post.repostsAt)}`);
  const lists = [
    p.followersAt && t(`Followers: ${formatShortDate(p.followersAt)}`, `Seguidores: ${formatShortDate(p.followersAt)}`),
    p.followingAt && t(`Following: ${formatShortDate(p.followingAt)}`, `Seguidos: ${formatShortDate(p.followingAt)}`),
  ].filter(Boolean);
  if (lists.length) return lists.join(' · ');
  return p.lookedUpAt ? t(`Profile: ${formatShortDate(p.lookedUpAt)}`, `Perfil: ${formatShortDate(p.lookedUpAt)}`) : '';
}

export const notedText = (noted: 'all' | 'part'): string => (noted === 'all' ? t('noted by you', 'anotado por ti') : t('one of the two, noted by you', 'una de las dos, anotada por ti'));

export const leanText = (lean: Lean): string =>
  lean === 'followed' ? t('Has at least 10 times more followers than it follows', 'Tiene al menos 10 veces más seguidores que seguidos') : t('Follows at least 10 times more accounts than follow it', 'Sigue al menos 10 veces más cuentas de las que la siguen');

function postText(post: Post): string {
  return [
    post.author ? t(`Post by @${post.author}`, `Tuit de @${post.author}`) : t('Post', 'Tuit'),
    post.name,
    t(`${post.people.length} people who reposted it, requested on ${formatDateTime(post.repostsAt)}`, `${post.people.length} personas que lo repostearon, consultadas el ${formatDateTime(post.repostsAt)}`),
  ].filter(Boolean).join(' · ');
}

/** Draws the focus-centred view with SVG and animates between focus changes. */
export class GraphRenderer {
  readonly svg: SVGSVGElement;
  private readonly viewport: SVGGElement;
  private readonly defs: SVGDefsElement;
  /** Faint slices of the circle, one per category around the focus. */
  private readonly sectorLayer: SVGGElement;
  private readonly idPrefix: string;
  /** Labels and dots drawn at rest, for the category names to keep clear of. */
  private taken: Box[] = [];
  /** Glow gradient id by color. */
  private readonly glows = new Map<string, string>();
  private readonly linkLayer: SVGGElement;
  private readonly nodeLayer: SVGGElement;
  /** A glimpse of what a profile connects to beyond the view, while pointing at it. */
  private readonly peekLayer: SVGGElement;
  private peekTimer = 0;
  private readonly hitLayer: SVGGElement;
  private readonly tip: HTMLElement;
  private readonly zoomBehavior: ZoomBehavior<SVGSVGElement, unknown>;

  private graph: GraphIndex | null = null;
  private view: RenderView | null = null;
  private nodes = new Map<string, NodeRec>();
  private links = new Map<string, LinkRec>();
  private linksByNode = new Map<string, string[]>();
  private anim: Timer | null = null;
  private size = { w: 0, h: 0 };
  private readonly resizeObserver: ResizeObserver;

  /** Pictures come from X's servers: they are only loaded while this is on. */
  private photos = true;

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: RendererCallbacks,
  ) {
    this.svg = svgEl('svg', 'graph');
    this.svg.setAttribute('role', 'group');
    this.svg.setAttribute('aria-label', t('Profile map', 'Mapa de perfiles'));
    this.viewport = svgEl('g', 'viewport');
    this.linkLayer = svgEl('g', 'links');
    this.nodeLayer = svgEl('g', 'nodes');
    this.hitLayer = svgEl('g', 'link-hits');
    this.sectorLayer = svgEl('g', 'sectors');
    this.peekLayer = svgEl('g', 'peek');
    this.viewport.append(this.sectorLayer, this.linkLayer, this.hitLayer, this.nodeLayer, this.peekLayer);
    this.defs = svgEl('defs');
    this.idPrefix = `glow-${++rendererSeq}`;
    const clip = svgEl('clipPath');
    clip.id = `${this.idPrefix}-round`;
    clip.setAttribute('clipPathUnits', 'objectBoundingBox');
    const round = svgEl('circle');
    for (const k of ['cx', 'cy', 'r']) round.setAttribute(k, '0.5');
    clip.append(round);
    this.defs.append(clip);
    this.tip = document.createElement('div');
    this.tip.className = 'link-tip';
    this.tip.hidden = true;
    this.tip.setAttribute('role', 'tooltip');
    this.svg.append(this.defs, this.viewport);
    container.append(this.svg, this.tip);

    this.zoomBehavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([MIN_SCALE, MAX_SCALE])
      // Explicit extent: the default reads the SVG's size, which fails before it is laid out.
      .extent(() => [
        [0, 0],
        [Math.max(1, this.size.w), Math.max(1, this.size.h)],
      ])
      .clickDistance(4)
      .on('zoom', (event: { transform: ZoomTransform }) => {
        this.hideTip();
        this.viewport.setAttribute('transform', event.transform.toString());
      });
    select(this.svg).call(this.zoomBehavior).on('dblclick.zoom', null);
    this.measure();
    select(this.svg).call(this.zoomBehavior.transform, zoomIdentity.translate(this.size.w / 2, this.size.h / 2));
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(container);
  }

  /** Stop animations and observers; used when the viewer is removed from a page. */
  destroy(): void {
    this.anim?.stop();
    window.clearTimeout(this.peekTimer);
    this.resizeObserver.disconnect();
    select(this.svg).interrupt('fit').interrupt('zoom').on('.zoom', null);
  }

  /** Start over with a new map. */
  setGraph(graph: GraphIndex | null): void {
    this.anim?.stop();
    this.graph = graph;
    this.view = null;
    this.nodes.clear();
    this.links.clear();
    this.linksByNode.clear();
    this.nodeLayer.replaceChildren();
    this.linkLayer.replaceChildren();
    this.sectorLayer.replaceChildren();
    this.hitLayer.replaceChildren();
    this.hideTip();
  }

  /** Show or hide profile pictures. */
  /** Color those whose following and followers are far apart. Shown from the next render. */
  leans = true;
  /** Those to call attention to. Shown from the next render. */
  suggested: ReadonlySet<string> = new Set();

  setPhotos(on: boolean): void {
    this.photos = on;
    for (const rec of this.nodes.values()) this.setPhoto(rec);
  }

  private setPhoto(rec: NodeRec): void {
    const url = this.photos && rec.depth <= 1 ? largerPhoto(this.graph?.get(rec.id)?.photo ?? '') : '';
    if (rec.photo.getAttribute('href') === (url || null)) return;
    rec.photo.toggleAttribute('hidden', !url);
    if (url) rec.photo.setAttribute('href', url);
    else rec.photo.removeAttribute('href');
  }

  /** Swap in an edited version of the same map, keeping what is on screen so changes animate. */
  replaceGraph(graph: GraphIndex): void {
    this.graph = graph;
  }

  /**
   * The fill of a glow: a radial gradient from the color to nothing, one per color
   * (made on first use). Plain gradients, no filters, so big maps stay smooth.
   */
  private glowFill(color: string | null): string {
    const key = color ?? 'accent';
    let id = this.glows.get(key);
    if (!id) {
      id = `${this.idPrefix}-${this.glows.size}`;
      const gradient = svgEl('radialGradient');
      gradient.id = id;
      for (const [offset, alpha] of [
        [0, 0.5],
        [0.38, 0.22],
        [0.7, 0.07],
        [1, 0],
      ]) {
        const stop = svgEl('stop');
        stop.setAttribute('offset', String(offset));
        stop.setAttribute('style', `stop-color: ${color ?? 'var(--accent)'}; stop-opacity: ${alpha}`);
        gradient.append(stop);
      }
      this.defs.append(gradient);
      this.glows.set(key, id);
    }
    return `url(#${id})`;
  }

  /**
   * The slices of the circle the focus's categories take: a faint wash of each
   * category's color fading outwards, and its name at the rim where there's room.
   * The old ones fade out as the new ones fade in.
   */
  private drawSectors(sectors: Sector[] | undefined): void {
    for (const old of [...this.sectorLayer.children]) {
      if (old.classList.contains('exiting')) continue;
      old.classList.add('exiting');
      setTimeout(() => old.remove(), DURATION);
    }
    const graph = this.graph;
    if (!sectors?.length || !graph) return;
    const group = svgEl('g', 'sector-set entering');
    const inner = 30;
    for (const s of sectors) {
      const category = graph.categories.get(s.category);
      if (!category) continue;
      const sweep = s.end - s.start;
      const large = sweep > Math.PI ? 1 : 0;
      const pt = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
      const path = svgEl('path', 'sector');
      path.setAttribute(
        'd',
        sweep >= Math.PI * 2 - 1e-3
          ? `M${pt(s.outer, 0)}A${s.outer},${s.outer} 0 1 1 ${pt(s.outer, Math.PI)}A${s.outer},${s.outer} 0 1 1 ${pt(s.outer, 0)}Z`
          : `M${pt(inner, s.start)}L${pt(s.outer, s.start)}A${s.outer},${s.outer} 0 ${large} 1 ${pt(s.outer, s.end)}L${pt(inner, s.end)}A${inner},${inner} 0 ${large} 0 ${pt(inner, s.start)}Z`,
      );
      path.setAttribute('fill', this.sectorFill(category.color, s.outer));
      const title = svgEl('title');
      title.textContent = category.name;
      path.append(title);
      group.append(path);
      // The name near the rim, where it runs into no label or dot (or not at all).
      const width = category.name.length * 7.4 + 8;
      if (sweep * s.outer > Math.max(110, width)) {
        const mid = (s.start + s.end) / 2;
        const cos = Math.cos(mid);
        const sin = Math.sin(mid);
        const anchor = Math.abs(cos) < 0.3 ? 'middle' : cos > 0 ? 'end' : 'start';
        for (const r of [s.outer - 12, s.outer - 44, s.outer + 6, s.outer - 76]) {
          const x = cos * r;
          const y = sin * r + (sin > 0.3 ? -5 : sin < -0.3 ? 5 : 0);
          const x0 = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
          const box = { x0, y0: y - 8, x1: x0 + width, y1: y + 8 };
          if (this.taken.some((b) => overlaps(b, box))) continue;
          this.taken.push(box);
          const label = svgEl('text', 'sector-name');
          label.setAttribute('x', x.toFixed(1));
          label.setAttribute('y', y.toFixed(1));
          label.setAttribute('dy', '0.35em');
          label.setAttribute('text-anchor', anchor);
          label.textContent = category.name;
          group.append(label);
          break;
        }
      }
    }
    this.sectorLayer.append(group);
    void group.getBoundingClientRect();
    group.classList.remove('entering');
  }

  /** A radial wash from the focus outwards, one per color and size. */
  private sectorFill(color: string, outer: number): string {
    const key = `sector ${color} ${Math.round(outer)}`;
    let id = this.glows.get(key);
    if (!id) {
      id = `${this.idPrefix}-${this.glows.size}`;
      const gradient = svgEl('radialGradient');
      gradient.id = id;
      gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
      gradient.setAttribute('cx', '0');
      gradient.setAttribute('cy', '0');
      gradient.setAttribute('r', String(Math.round(outer)));
      for (const [offset, alpha] of [
        [0, 0],
        [0.3, 1],
        [0.8, 0.55],
        [1, 0],
      ]) {
        const stop = svgEl('stop');
        stop.setAttribute('offset', String(offset));
        stop.setAttribute('style', `stop-color: ${color}; stop-opacity: calc(${alpha} * var(--sector-strength))`);
        gradient.append(stop);
      }
      this.defs.append(gradient);
      this.glows.set(key, id);
    }
    return `url(#${id})`;
  }

  render(view: RenderView, options: { animate: boolean }): void {
    const graph = this.graph;
    if (!graph) return;
    this.anim?.stop();
    this.removeExiting();
    this.hideTip();
    window.clearTimeout(this.peekTimer);
    this.unpeek();
    this.view = view;
    const { depths, labelDepth2 } = view.visibility;
    const entering: Element[] = [];

    // --- Nodes ---
    for (const [id, depth] of depths) {
      const node = graph.get(id)!;
      let rec = this.nodes.get(id);
      const target = view.layout.positions.get(id)!;
      if (!rec) {
        rec = this.createNode(id);
        const start = this.enterPosition(id, depth, depths) ?? target;
        rec.cur = { x: start.x, y: start.y, r: 0 };
        this.nodes.set(id, rec);
        this.nodeLayer.append(rec.el);
        entering.push(rec.el);
      }
      rec.exiting = false;
      rec.depth = depth;
      rec.from = { ...rec.cur };
      rec.to = { x: target.x, y: target.y, r: RADIUS[depth] };
      rec.labelKey = '';
      this.setPhoto(rec);

      const own = graph.categoriesOf(id);
      const category = own[0];
      rec.pie.replaceChildren(...(own.length > 1 ? pieSlices(own.map((c) => c.color)) : []));
      rec.el.setAttribute('class', `node d${depth}${view.trail?.includes(id) ? ' visited' : ''}${category ? ' has-cat' : ''}`);
      if (category) rec.el.style.setProperty('--cat', category.color);
      else rec.el.style.removeProperty('--cat');
      // The focus without a category glows in the accent color, like its dot.
      const lean = this.leans ? leanOf(node) : null;
      rec.el.classList.toggle('lean', !!lean);
      rec.el.classList.toggle('lean-followed', lean === 'followed');
      rec.el.classList.toggle('lean-follows', lean === 'follows');
      const suggested = this.suggested.has(id);
      rec.el.classList.toggle('suggested', suggested);
      rec.glow.setAttribute('fill', this.glowFill(lean === 'followed' ? 'var(--lean-shine)' : suggested ? 'var(--suggest)' : category ? category.color : depth === 0 ? null : 'var(--node-1)'));
      const handle = nodeName(node);
      rec.label.textContent = node.starred ? `★ ${handle}` : suggested ? `☆ ${handle}` : handle;
      rec.asked.textContent = askedText(node);
      rec.el.classList.toggle('asked', !!node.followersAt || !!node.followingAt || !!node.post);
      rec.el.classList.toggle('is-post', !!node.post);
      const text = node.post ? postText(node.post) : [
        `${node.name} (${handle})`,
        own.map((c) => c.name).join(', '),
        lean && leanText(lean),
        suggested && t('suggestion: highlight it', 'sugerencia: destacarlo'),
        node.starred && t('highlighted by you', 'destacado por ti'),
        t(`data from ${formatDateTime(node.fetchedAt)}`, `datos del ${formatDateTime(node.fetchedAt)}`),
        node.followersAt ? t(`followers requested on ${formatDateTime(node.followersAt)}`, `seguidores consultados el ${formatDateTime(node.followersAt)}`) : t('followers never requested', 'seguidores sin consultar'),
        node.followingAt && t(`who it follows requested on ${formatDateTime(node.followingAt)}`, `seguidos consultados el ${formatDateTime(node.followingAt)}`),
      ].filter(Boolean).join(' · ');
      rec.title.textContent = text;
      rec.el.setAttribute('aria-label', depth === 0 ? `${text} · ${t('focused', 'en el centro')}` : text);
    }
    this.chooseLabels(depths, labelDepth2);
    this.drawSectors(view.layout.sectors);

    // Focus on top, then by depth so nearer nodes paint over farther ones.
    const order = [...depths.keys()].sort((a, b) => depths.get(b)! - depths.get(a)!);
    for (const id of order) this.nodeLayer.append(this.nodes.get(id)!.el);

    for (const rec of this.nodes.values()) {
      if (depths.has(rec.id)) continue;
      rec.exiting = true;
      rec.el.classList.add('exiting');
      rec.from = { ...rec.cur };
      rec.to = { ...rec.cur, r: 0 };
    }

    // --- Links ---
    const visibleLinks = new Set<string>();
    const way = view.trail ? [view.focusId, ...view.trail] : [];
    const trailLinks = new Set(way.slice(1).map((id, i) => linkKey(way[i], id)));
    this.linksByNode.clear();
    for (const id of depths.keys()) {
      for (const nb of graph.neighbors(id)) {
        if (!depths.has(nb) || id > nb) continue;
        const key = linkKey(id, nb);
        visibleLinks.add(key);
        let rec = this.links.get(key);
        if (!rec) {
          rec = { el: svgEl('path'), a: id, b: nb, exiting: false, loop: false, hit: this.createHit(key), arrows: svgEl('path'), ab: false, ba: false };
          this.links.set(key, rec);
          this.linkLayer.append(rec.el, rec.arrows);
          entering.push(rec.el, rec.arrows);
        }
        rec.exiting = false;
        rec.hit.classList.remove('exiting');
        const da = depths.get(id)!;
        const db = depths.get(nb)!;
        rec.ab = graph.follows(rec.a, rec.b);
        rec.ba = graph.follows(rec.b, rec.a);
        // Same distance from the focus: followers who are also connected to each other.
        rec.loop = da === db;
        // Seen from the one in the middle: who follows it, and who it follows.
        const outward = da === 0 ? rec.ab : rec.ba;
        const side = Math.min(da, db) || rec.loop || (rec.ab && rec.ba) ? '' : outward ? ' followed-by-focus' : ' follows-focus';
        const kind = `l${Math.max(da, db)}${side}${rec.ab && rec.ba ? ' mutual' : ''}${trailLinks.has(key) ? ' trail' : ''}${rec.loop ? ' loop' : ''}${graph.get(id)?.post || graph.get(nb)?.post ? ' to-post' : ''}${graph.notedBetween(id, nb) === 'all' ? ' noted' : ''}`;
        rec.el.setAttribute('class', `link ${kind}`);
        rec.arrows.setAttribute('class', `arrow ${kind}`);
        for (const end of [id, nb]) {
          if (!this.linksByNode.has(end)) this.linksByNode.set(end, []);
          this.linksByNode.get(end)!.push(key);
        }
      }
    }
    for (const [key, rec] of this.links) {
      if (visibleLinks.has(key)) continue;
      rec.exiting = true;
      rec.el.classList.add('exiting');
      rec.arrows.classList.add('exiting');
      rec.hit.classList.add('exiting');
    }

    // Let entering elements start transparent, then fade in via CSS.
    for (const el of entering) el.classList.add('entering');
    void this.nodeLayer.getBoundingClientRect();
    for (const el of entering) el.classList.remove('entering');

    const animate = options.animate && !reducedMotion();
    if (!animate) {
      this.step(1);
      this.removeExiting();
    } else {
      this.anim = timer((elapsed) => {
        const t = Math.min(1, elapsed / DURATION);
        this.step(easeCubicInOut(t));
        if (t >= 1) {
          this.anim?.stop();
          this.anim = null;
          this.removeExiting();
        }
      });
    }
    this.recenter(animate);
  }

  /** Smoothly bring the focus back to the middle, at a zoom that fits its neighbourhood. */
  recenter(animate = true): void {
    const t = this.fitTransform();
    const sel = select(this.svg);
    if (animate && !reducedMotion()) {
      sel.transition('fit').duration(DURATION).ease(easeCubicInOut).call(this.zoomBehavior.transform, t);
    } else {
      sel.interrupt('fit').call(this.zoomBehavior.transform, t);
    }
  }

  zoomBy(factor: number): void {
    const sel = select(this.svg);
    if (reducedMotion()) sel.call(this.zoomBehavior.scaleBy, factor);
    else sel.transition('zoom').duration(250).call(this.zoomBehavior.scaleBy, factor);
  }

  // ---------------------------------------------------------------------------

  private createNode(id: string): NodeRec {
    const el = svgEl('g', 'node');
    el.dataset.id = id;
    el.setAttribute('role', 'button');
    const glow = svgEl('circle', 'glow');
    const hit = svgEl('circle', 'hit');
    const dot = svgEl('circle', 'dot');
    const photo = svgEl('image', 'photo');
    photo.setAttribute('clip-path', `url(#${this.idPrefix}-round)`);
    photo.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    photo.setAttribute('hidden', '');
    photo.addEventListener('error', () => photo.setAttribute('hidden', ''));
    const label = svgEl('text', 'label');
    const title = svgEl('title');
    const asked = svgEl('text', 'label asked-date');
    const askedRing = svgEl('circle', 'asked-ring');
    const leanRing = svgEl('circle', 'lean-ring');
    const suggestRing = svgEl('circle', 'suggest-ring');
    const pie = svgEl('g', 'pie');
    el.append(title, glow, hit, suggestRing, askedRing, leanRing, dot, pie, photo, label, asked);

    el.addEventListener('click', (event) => {
      event.stopPropagation();
      this.callbacks.onSelect(id);
    });
    el.addEventListener('pointerenter', () => this.setHover(id, true));
    el.addEventListener('pointerleave', () => this.setHover(id, false));

    const zero = { x: 0, y: 0, r: 0 };
    return { id, el, glow, labelSide: 'auto', hit, dot, photo, label, asked, askedRing, leanRing, suggestRing, pie, title, depth: 0, cur: zero, from: zero, to: zero, exiting: false, labelKey: '' };
  }

  /** New nodes grow out of a neighbour that is already on screen (e.g. their parent). */
  private enterPosition(id: string, depth: number, depths: Map<string, number>): Geometry | undefined {
    let fallback: Geometry | undefined;
    for (const nb of this.graph!.neighbors(id)) {
      const rec = this.nodes.get(nb);
      if (!rec || rec.exiting) continue;
      if (depths.get(nb) === depth - 1) return rec.cur;
      fallback ??= rec.cur;
    }
    return fallback;
  }

  private setHover(id: string, on: boolean): void {
    const rec = this.nodes.get(id);
    if (!rec || rec.exiting) return;
    rec.el.classList.toggle('hover', on);
    // Lingering on a profile: the rest steps back, and what it connects to beyond
    // the view shows around it for a moment.
    window.clearTimeout(this.peekTimer);
    if (on) this.peekTimer = window.setTimeout(() => this.peek(id), PEEK_DELAY);
    else this.unpeek();
    for (const key of this.linksByNode.get(id) ?? []) {
      const link = this.links.get(key);
      if (!link) continue;
      link.el.classList.toggle('hl', on);
      link.arrows.classList.toggle('hl', on);
      const other = link.a === id ? link.b : link.a;
      this.nodes.get(other)?.el.classList.toggle('nb-hover', on);
    }
    // Hovering a neighbour of the focus says who follows whom.
    const focus = this.view?.focusId;
    if (!focus || id === focus) return;
    const key = linkKey(focus, id);
    if (on && this.links.has(key)) this.showTip(key);
    else if (!on) this.hideTip();
  }

  /** Show around a profile the ones it connects to that aren't drawn. */
  private peek(id: string): void {
    const rec = this.nodes.get(id);
    const graph = this.graph;
    const view = this.view;
    if (!rec || rec.exiting || !graph || !view) return;
    this.svg.classList.add('hover-lit');
    const depths = view.visibility.depths;
    const beyond = [...graph.neighbors(id)].filter((nb) => !depths.has(nb));
    this.peekLayer.replaceChildren();
    if (!beyond.length || id === view.focusId) return;
    beyond.sort((a, b) => graph.degree(b) - graph.degree(a) || nodeName(graph.get(a)).localeCompare(nodeName(graph.get(b))));
    const shown = beyond.slice(0, PEEK_MAX);
    const { x, y, r } = rec.cur;
    const base = Math.hypot(x, y) > 1 ? Math.atan2(y, x) : -Math.PI / 2;
    const reach = r + 58 + shown.length * 2;
    const step = Math.min(0.42, (Math.PI * 0.85) / Math.max(shown.length - 1, 1));
    const slot = (i: number) => base + (i - (shown.length - 1) / 2) * step;
    const group = svgEl('g', 'peek-set');
    this.peekLayer.append(group);
    // Names don't run into each other, or into the names and dots already drawn: each
    // tries a little further out until it finds room.
    const placed: Box[] = [...this.taken];
    const boxOf = (el: SVGGraphicsElement): Box => {
      const b = el.getBBox();
      return { x0: b.x - 2, y0: b.y - 1, x1: b.x + b.width + 2, y1: b.y + b.height + 1 };
    };
    const putLabel = (label: SVGTextElement, a: number, gx: number, gy: number) => {
      const c = Math.cos(a);
      const vertical = Math.abs(c) < 0.15;
      label.setAttribute('x', (gx + (vertical ? 0 : c > 0 ? 8 : -8)).toFixed(1));
      label.setAttribute('y', (gy + (vertical ? (Math.sin(a) > 0 ? 16 : -9) : 0)).toFixed(1));
      label.setAttribute('dy', vertical ? '0' : '0.35em');
      label.setAttribute('text-anchor', vertical ? 'middle' : c > 0 ? 'start' : 'end');
    };
    const dotBox = (p: { gx: number; gy: number }): Box => ({ x0: p.gx - 6, y0: p.gy - 6, x1: p.gx + 6, y1: p.gy + 6 });
    /** Try each place in turn; keep the first with room for the name (and its dot), or the one that collides least. */
    const settle = (label: SVGTextElement, places: { a: number; gx: number; gy: number }[], move: (p: { a: number; gx: number; gy: number }) => void, withDot = true) => {
      let best = places[0];
      let fewest = Infinity;
      for (const p of places) {
        putLabel(label, p.a, p.gx, p.gy);
        const box = boxOf(label);
        const own = withDot ? [box, dotBox(p)] : [box];
        const hits = placed.filter((b) => own.some((o) => overlaps(b, o))).length;
        if (hits < fewest) {
          fewest = hits;
          best = p;
        }
        if (!hits) break;
      }
      putLabel(label, best.a, best.gx, best.gy);
      move(best);
      placed.push(boxOf(label));
    };
    shown.forEach((nb, i) => {
      const a = slot(i);
      const line = svgEl('line', 'peek-link');
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('y1', y.toFixed(1));
      const dot = svgEl('circle', 'peek-dot');
      dot.setAttribute('r', '4.5');
      const color = graph.categoryOf(nb)?.color;
      if (color) dot.style.setProperty('--cat', color);
      const label = svgEl('text', 'peek-label');
      label.textContent = nodeName(graph.get(nb));
      group.append(line, dot, label);
      const places = [0, 1, 2, 3].map((k) => ({ a, gx: x + Math.cos(a) * (reach + k * 24), gy: y + Math.sin(a) * (reach + k * 24) }));
      settle(label, places, (p) => {
        line.setAttribute('x2', p.gx.toFixed(1));
        line.setAttribute('y2', p.gy.toFixed(1));
        dot.setAttribute('cx', p.gx.toFixed(1));
        dot.setAttribute('cy', p.gy.toFixed(1));
        placed.push(dotBox(p));
      });
    });
    if (beyond.length > shown.length) {
      // How many more: where the arc would go on, at either end, or further out.
      const more = svgEl('text', 'peek-label peek-more');
      more.textContent = t(`+${beyond.length - shown.length} more`, `+${beyond.length - shown.length} más`);
      group.append(more);
      const at = (a: number, d: number) => ({ a, gx: x + Math.cos(a) * d, gy: y + Math.sin(a) * d });
      const places = [at(slot(shown.length), reach), at(slot(-1), reach), at(slot(shown.length), reach + 24), at(slot(-1), reach + 24), ...[1, 2, 3].map((k) => at(base, reach + 24 * (k + 1)))];
      settle(more, places, () => undefined, false);
    }
    void group.getBoundingClientRect();
    group.classList.add('shown');
  }

  private unpeek(): void {
    this.svg.classList.remove('hover-lit');
    this.peekLayer.replaceChildren();
  }

  private createHit(key: string): SVGPathElement {
    const hit = svgEl('path', 'link-hit');
    hit.dataset.link = key.replace('\u0000', ' ');
    this.linkEvents(hit, key);
    this.hitLayer.append(hit);
    return hit;
  }

  /** Hover lights up a connection and says who follows whom. */
  private linkEvents(el: SVGElement, key: string): void {
    const highlight = (on: boolean) => {
      const link = this.links.get(key);
      if (!link || link.exiting) return;
      link.el.classList.toggle('hl', on);
      link.arrows.classList.toggle('hl', on);
      if (on) this.showTip(key);
      else this.hideTip();
    };
    el.addEventListener('pointerenter', () => highlight(true));
    el.addEventListener('pointerleave', () => highlight(false));
  }

  private showTip(key: string): void {
    const link = this.links.get(key);
    const a = link && this.nodes.get(link.a)?.cur;
    const b = link && this.nodes.get(link.b)?.cur;
    if (!link || !a || !b) return;
    const [x, y] = ((m) => zoomTransform(this.svg).apply([m.x, m.y]))(linkShape(a, b, link.loop).mid);
    const name = (id: string) => nodeName(this.graph?.get(id));
    const [from, to] = link.ab ? [link.a, link.b] : [link.b, link.a];
    const post = [link.a, link.b].find((id) => this.graph?.get(id)?.post);
    const person = post === link.a ? link.b : link.a;
    this.tip.textContent = post
      ? this.graph!.get(post)!.post!.people.includes(person)
        ? t(`${name(person)} reposted this post`, `${name(person)} reposteó este tuit`)
        : t(`${name(person)} wrote this post`, `${name(person)} escribió este tuit`)
      :
      link.ab && link.ba
        ? t(`${name(link.a)} and ${name(link.b)} follow each other`, `${name(link.a)} y ${name(link.b)} se siguen mutuamente`)
        : t(`${name(from)} follows ${name(to)}`, `${name(from)} sigue a ${name(to)}`);
    const noted = this.graph?.notedBetween(link.a, link.b);
    if (noted) this.tip.textContent += ` · ${notedText(noted)}`;
    this.tip.style.left = `${Math.max(8, Math.min(this.size.w - 8, x)).toFixed(0)}px`;
    this.tip.style.top = `${Math.max(8, y).toFixed(0)}px`;
    this.tip.hidden = false;
  }

  private hideTip(): void {
    this.tip.hidden = true;
  }

  private step(t: number): void {
    for (const rec of this.nodes.values()) {
      rec.cur = {
        x: rec.from.x + (rec.to.x - rec.from.x) * t,
        y: rec.from.y + (rec.to.y - rec.from.y) * t,
        r: rec.from.r + (rec.to.r - rec.from.r) * t,
      };
      this.paintNode(rec);
    }
    for (const link of this.links.values()) {
      const a = this.nodes.get(link.a)?.cur;
      const b = this.nodes.get(link.b)?.cur;
      if (!a || !b) continue;
      const { d, control } = linkShape(a, b, link.loop);
      link.el.setAttribute('d', d);
      link.hit.setAttribute('d', d);
      const size = Math.max(5, Math.min(9, Math.min(a.r, b.r) * 0.9 + 2));
      link.arrows.setAttribute('d', (link.ab ? arrowHead(control, b, size) : '') + (link.ba ? arrowHead(control, a, size) : ''));
    }
  }

  private paintNode(rec: NodeRec): void {
    const { x, y, r } = rec.cur;
    rec.el.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
    rec.dot.setAttribute('r', r.toFixed(2));
    rec.pie.setAttribute('transform', `scale(${Math.max(0, r - 0.5).toFixed(2)})`);
    // The two rings never cover each other.
    const lean = rec.el.classList.contains('lean');
    rec.leanRing.setAttribute('r', (r + 1.5).toFixed(2));
    rec.suggestRing.setAttribute('r', (r + 4).toFixed(2));
    rec.askedRing.setAttribute('r', (r + (lean ? 5.5 : 3)).toFixed(2));
    const shines = rec.el.classList.contains('lean-followed') || rec.el.classList.contains('suggested');
    rec.glow.setAttribute('r', (r * GLOW_REACH * (shines ? 1.4 : 1) + (shines ? 8 : 3)).toFixed(2));
    // The rim of the dot stays visible around the picture: it carries the category's color.
    const p = Math.max(0, r - (rec.depth === 0 ? 3 : 2.5));
    for (const k of ['x', 'y']) rec.photo.setAttribute(k, (-p).toFixed(2));
    for (const k of ['width', 'height']) rec.photo.setAttribute(k, (p * 2).toFixed(2));
    rec.hit.setAttribute('r', (Math.max(r, 4) + 9).toFixed(1));
    this.placeLabel(rec);
  }

  /**
   * Decide which labels to show at rest. The focus, first-degree and priority
   * labels always show; other second-degree labels show only where they don't
   * collide with one already placed (better-connected profiles win). Hidden labels
   * still appear on hover.
   */
  private chooseLabels(depths: Map<string, number>, labelDepth2: boolean): void {
    const graph = this.graph!;
    const placed: Box[] = [];
    const candidates = [...depths.keys()]
      .filter((id) => depths.get(id)! <= (labelDepth2 ? 2 : 1))
      .sort((a, b) => depths.get(a)! - depths.get(b)! || graph.degree(b) - graph.degree(a));
    // Dots are in the way too when a label moves to another side.
    const dots: { id: string; box: Box }[] = [];
    for (const id of depths.keys()) {
      const { x, y, r } = this.nodes.get(id)!.to;
      dots.push({ id, box: { x0: x - r - 1, y0: y - r - 1, x1: x + r + 1, y1: y + r + 1 } });
    }
    for (const id of candidates) {
      const rec = this.nodes.get(id)!;
      const depth = depths.get(id)!;
      const { x, y, r } = rec.to;
      const text = rec.label.textContent ?? '';
      const boxAt = (side: LabelSide) => labelBox(x, y, placeLabelAt(x, y, r, depth === 0, side), text, FONT_SIZE[depth], rec.asked.textContent ?? '');
      rec.labelSide = 'auto';
      let box = boxAt(rec.labelSide);
      let show = depth <= 1 || !placed.some((b) => overlaps(b, box));
      // Taken: try the other sides before hiding the name (it still shows on hover).
      for (const side of show ? [] : OTHER_SIDES) {
        const other = boxAt(side);
        if (placed.some((b) => overlaps(b, other)) || dots.some((d) => d.id !== id && overlaps(d.box, other))) continue;
        rec.labelSide = side;
        box = other;
        show = true;
        break;
      }
      if (show) placed.push(box);
      rec.el.classList.toggle('labeled', show);
    }
    this.taken = [...placed, ...dots.map((d) => d.box)];
  }

  private placeLabel(rec: NodeRec): void {
    const { x, y, r } = rec.cur;
    const p = placeLabelAt(x, y, r, rec.depth === 0 && !rec.exiting, rec.labelSide);
    const dy = p.align === 'center' ? '0.35em' : p.align === 'below' ? '0.9em' : '0';
    const key = `${p.lx.toFixed(1)},${p.ly.toFixed(1)},${p.anchor},${dy}`;
    if (key === rec.labelKey) return;
    rec.labelKey = key;
    rec.label.setAttribute('x', p.lx.toFixed(1));
    // Two lines share the place of one: side by side with the dot, or stacked away from it.
    const two = !!rec.asked.textContent;
    const up = !two ? 0 : p.align === 'center' ? ASKED_LINE / 2 : p.align === 'above' ? ASKED_LINE : 0;
    rec.label.setAttribute('y', (p.ly - up).toFixed(1));
    rec.asked.setAttribute('x', p.lx.toFixed(1));
    rec.asked.setAttribute('y', (p.ly - up + ASKED_LINE + (p.align === 'below' ? FONT_SIZE[rec.depth] * 0.95 : p.align === 'center' ? 4 : 0)).toFixed(1));
    rec.asked.setAttribute('text-anchor', p.anchor);
    rec.label.setAttribute('dy', dy);
    rec.label.setAttribute('text-anchor', p.anchor);
  }

  private removeExiting(): void {
    for (const [id, rec] of this.nodes) {
      if (!rec.exiting) continue;
      rec.el.remove();
      this.nodes.delete(id);
    }
    for (const [key, rec] of this.links) {
      if (!rec.exiting) continue;
      rec.el.remove();
      rec.arrows.remove();
      rec.hit.remove();
      this.links.delete(key);
    }
  }

  /**
   * Fit the focus and its second-degree ring on screen. If that would make labels
   * too small to read (big maps, small screens), fit the first ring instead and let
   * the outer ring run off the edges; pan or zoom out to see it.
   */
  private fitTransform(): ZoomTransform {
    // Measure now: a map shown right as the page opens can come before the first resize report.
    this.measure();
    const { w, h } = this.size;
    const scaleFor = (maxDepth: number) => {
      let ex = 0;
      let ey = 0;
      if (this.view) {
        const { depths } = this.view.visibility;
        for (const [id, p] of this.view.layout.positions) {
          if (!depths.has(id)) continue;
          if ((depths.get(id) ?? 9) > maxDepth) continue;
          ex = Math.max(ex, Math.abs(p.x));
          ey = Math.max(ey, Math.abs(p.y));
        }
      }
      // Leave room for labels, which stick out sideways more than up and down.
      return Math.min(1.1, (w / 2 - 16) / (ex + 150), (h / 2 - 16) / (ey + 50));
    };
    let k = scaleFor(this.view && this.view.visibility.counts[2] > 0 ? 2 : 1);
    if (k < 0.72) k = Math.max(k, Math.min(0.9, scaleFor(1)));
    k = Math.max(MIN_SCALE, k);
    return zoomIdentity.translate(w / 2, h / 2).scale(k);
  }

  private measure(): void {
    const rect = this.container.getBoundingClientRect();
    this.size = { w: rect.width, h: rect.height };
  }

  private onResize(): void {
    const before = this.size;
    this.measure();
    const dw = this.size.w - before.w;
    const dh = this.size.h - before.h;
    if (!dw && !dh) return;
    const sel = select(this.svg);
    const t = zoomTransform(this.svg);
    sel.interrupt('fit').call(this.zoomBehavior.transform, zoomIdentity.translate(t.x + dw / 2, t.y + dh / 2).scale(t.k));
  }
}
