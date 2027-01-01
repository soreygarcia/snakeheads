import type { Category, Follow, Post, Profile, Topic, TweetKind, XList } from '../data/model';
import type { Advice, Reason } from '../data/advice';
import { placesOf } from '../data/places';
import { foldText } from '../data/project';
import { sharedGroups, type Shared, type SharedKind } from '../data/shared';
import { ageAxis, ageDays, applyFilters, countAxis, followRatio, hasFilters, isPlotted, leanOf, noFilters, relationOf, pile, postsPerDay, rateAxis, recentPerDay, sortProfiles, spotsFor, type ChartId, type Filters, type Lean, type Relation, type SortKey, type Spot } from '../data/patterns';
import { largerPhoto, leanText } from '../graph/renderer';
import { getLang, t } from '../i18n';
import { h, type Child } from './dom';
import { formatDate, formatNumber } from './format';
import { pieSlices } from './pie';
import { icon } from './icons';
import { reasonText, swatch } from './details';
import { alikeView, arrivalView, galleryView, groupsView, pendingView, starredView, traitsView, type Stage } from './people';
import { amplifiedView, clockView, listsView, repeatedView, timesView, topicsView, weekView } from './posting';
import { hasExtras, peopleOf } from '../data/extras';
import { svg } from './svg';
import { commonWords } from '../data/insights';
import type { GraphIndex } from '../graph/graph';

export interface PatternsHost {
  onSelect(id: string): void;
  onStar(id: string): void;
  /** Leave a suggestion as looked at. */
  onSeen(id: string): void;
  /** Add a category to several profiles, or remove it from them (null: remove them all). */
  onAssign(ids: string[], category: string | null | 'new', on: boolean): void;
  onMention(username: string): void;
  onWords(words: string): void;
  onList(list: XList): void;
  onTopic(topic: Topic): void;
  onDropTopic(id: string): void;
  onPost(id: string): void;
}

export interface PatternsData {
  profiles: Profile[];
  categories: Category[];
  posts: { id: string; name: string; post: Post }[];
  topics: { topic: Topic; name: string }[];
  follows: Follow[];
  /** What the map was built from, to look at one part of it. */
  groups: { id: string; name: string; count: number }[];
  /** What stands out in each one, and which ones glow on the map. */
  advice: Map<string, Advice>;
  suggested: Set<string>;
  /** Everything on the map, whatever the filters. */
  graph: GraphIndex;
  head: string | null;
  focus: string;
  photos: boolean;
  /** Connections of a profile on the map. */
  links: (id: string) => number;
}

/** What survives a change of language. */
export interface PatternsState {
  chart: ChartId;
  chosen: Set<string>;
  sort: SortKey;
  down: boolean;
  filters: Filters;
  /** Places one by one, or each location as it was written. */
  placeParts: boolean;
  placeSearch: string;
  emojis: boolean;
  amplified: TweetKind | 'all';
  repeated: 'tags' | 'links';
  /** Which of the pending ones is on screen. */
  pendingAt: number;
  /** The chart last seen in each section. */
  last: Partial<Record<SectionId, ChartId>>;
}

/** What the person wants to know, and the charts that show it. */
type SectionId = 'when' | 'how' | 'posting' | 'alike' | 'who';
const SECTIONS: Record<SectionId, ChartId[]> = {
  when: ['created', 'hours', 'arrival'],
  how: ['rhythm', 'recent', 'following', 'likes', 'media', 'verified'],
  posting: ['week', 'clock', 'amplified', 'repeated', 'topics', 'times', 'lists'],
  alike: ['shared', 'alike', 'traits', 'places', 'words', 'groups'],
  who: ['starred', 'pending', 'gallery'],
};
const sectionOf = (chart: ChartId): SectionId => (Object.keys(SECTIONS) as SectionId[]).find((id) => SECTIONS[id].includes(chart))!;
/** These take the whole height: they already show who each one is. */
const FULL: ChartId[] = ['arrival', 'alike', 'groups', 'gallery', 'starred', 'pending', 'week', 'clock', 'topics', 'times'];
export const patternsState = (): PatternsState => ({ chart: 'created', chosen: new Set(), sort: 'created', down: true, filters: noFilters(), placeParts: true, placeSearch: '', emojis: false, amplified: 'all', repeated: 'tags', pendingAt: 0, last: {} });

interface Range {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
type Tick = { at: number; label: string };

const PAD = { left: 56, right: 22, top: 18, bottom: 42 };
const DAY = 86_400_000;

type Mark = 'look' | Lean;

/** A number that is one of the reasons a profile stands out: the color of the map, and why in words. */
const marked = (value: string, mark: Mark | null, why: string): Child =>
  mark ? h('span', { class: `mark-value ${mark}`, title: why }, value, h('span', { class: 'mark-why' }, ` (${why})`)) : value;

export const rateText = (v: number | null): string => (v === null ? '–' : v > 0 && v < 0.1 ? t('under 0.1', 'menos de 0,1') : new Intl.NumberFormat(getLang(), { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v));

/**
 * Ways to look at the profiles already in the project, and a list to sort
 * them. It places them by what X says and nothing else: no scores, no warnings.
 * A group chosen in one chart stays chosen in the others.
 */
export class PatternsView {
  readonly el: HTMLElement;
  private data: PatternsData | null = null;
  private readonly head = h('div', { class: 'patterns-head' });
  private readonly filterBar = h('div', { class: 'patterns-filters', role: 'group', 'aria-label': t('Filters', 'Filtros') });
  private readonly plot = h('div', { class: 'patterns-plot' });
  private readonly tip = h('div', { class: 'patterns-tip', hidden: true, role: 'tooltip' });
  private readonly bar = h('div', { class: 'patterns-bar' });
  private readonly table = h('div', { class: 'patterns-table', tabindex: '0' });
  private zoom: Range | null = null;
  /** The menu of filters that is open, so redrawing doesn't close it. */
  private menu: 'groups' | 'filters' | null = null;
  private shownChart: ChartId | null = null;
  private scrolled = 0;
  /** The last rectangle drawn, in axis units, to zoom into. */
  private drawn: Range | null = null;
  private spots: { spot: Spot; cx: number; cy: number }[] = [];
  private readonly resize: ResizeObserver;

  constructor(
    private readonly state: PatternsState,
    private readonly host: PatternsHost,
  ) {
    this.el = h('section', { class: 'patterns', hidden: true, 'aria-label': t('Patterns', 'Patrones') }, this.head, this.filterBar, this.plot, this.bar, this.table);
    this.table.setAttribute('aria-label', t('List of profiles', 'Lista de perfiles'));
    this.el.addEventListener('pointerdown', (e) => {
      if (this.menu && !(e.target as Element).closest('.filter-menu[open]')) this.closeMenu();
    });
    this.filterBar.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.menu) return;
      e.stopPropagation();
      const summary = this.filterBar.querySelector<HTMLElement>('[open] summary');
      this.closeMenu();
      summary?.focus();
    });
    this.resize = new ResizeObserver(() => !this.el.hidden && this.drawChart());
    this.resize.observe(this.plot);
  }

  destroy(): void {
    this.resize.disconnect();
  }

  update(data: PatternsData): void {
    this.data = data;
    const known = new Set(data.profiles.map((p) => p.id));
    for (const id of [...this.state.chosen]) if (!known.has(id)) this.state.chosen.delete(id);
    if (!this.el.hidden) this.draw();
  }

  show(on: boolean): void {
    // Hiding it loses how far the list was scrolled.
    if (!on && !this.el.hidden) this.scrolled = this.table.scrollTop;
    const back = on && this.el.hidden;
    this.el.hidden = !on;
    if (on && this.data) this.draw();
    if (back) this.table.scrollTop = this.scrolled;
  }

  /** The profiles left by the filters. */
  private get seen(): Profile[] {
    return applyFilters(this.data!.profiles, this.state.filters, this.posts, this.data!.follows);
  }
  /** What people can be filtered by: a post they reposted, or a topic they are in. */
  private get posts(): Pick<Post, 'id' | 'people'>[] {
    return [...this.data!.posts.map((x) => x.post), ...this.data!.topics.map((x) => ({ id: x.topic.id, people: peopleOf(x.topic) }))];
  }

  private draw(): void {
    // A post taken off the map can't be a filter any more.
    if (!this.posts.some((x) => x.id === this.state.filters.post)) this.state.filters.post = null;
    this.state.filters.groups = this.state.filters.groups.filter((id) => this.data!.groups.some((g) => g.id === id));
    this.keepSeen();
    this.drawHead();
    this.drawFilters();
    this.drawChart();
    this.drawList();
  }

  private changed(): void {
    this.drawChart();
    this.drawList();
  }

  // ------------------------------------------------------------------ Heading

  private drawHead(): void {
    const { chart } = this.state;
    const names: [ChartId, string, string][] = [
      ['created', t('Creation date', 'Fecha de creación'), t('Each account sits on the day it was created. Accounts made around the same time pile up.', 'Cada cuenta está en el día en que se creó. Las creadas por las mismas fechas se amontonan.')],
      ['hours', t('Day and hour', 'Día y hora'), t('The day each account was created and the time, in UTC. Those made one right after another sit side by side.', 'El día en que se creó cada cuenta y a qué hora, en UTC. Las creadas una tras otra quedan juntas.')],
      ['rhythm', t('Rhythm', 'Ritmo'), t('How old each account is and how much it has posted per day, on average since it was created.', 'Qué tan antigua es cada cuenta y cuánto ha publicado por día, en promedio desde que se creó.')],
      ['recent', t('Recent rhythm', 'Ritmo reciente'), t('Posts per day between the last two dates it came from X, next to its lifelong average. Above the line, it posts more than it used to.', 'Publicaciones por día entre las dos últimas fechas en que llegó de X, frente a su promedio de siempre. Arriba de la línea, publica más que antes.')],
      ['following', t('Following and followers', 'Seguidos y seguidores'), t('Above the line, an account follows more than follow it. Each step on the scale is ten times more.', 'Arriba de la línea, la cuenta sigue a más de los que la siguen. Cada paso de la escala es diez veces más.')],
      ['likes', t('Posts and likes', 'Publicaciones y likes'), t('How much each account posts (its reposts count too) and how many likes it has given. Above the line, it likes more than it posts.', 'Cuánto publica cada cuenta (sus reposts también cuentan) y cuántos likes ha dado. Arriba de la línea, da más likes de lo que publica.')],
      ['media', t('Photos and videos', 'Fotos y videos'), t('How much each account posts (its reposts count too) and how many photos and videos of its own it has.', 'Cuánto publica cada cuenta (sus reposts también cuentan) y cuántas fotos y videos propios tiene.')],
      ['verified', t('Verified followers', 'Seguidores verificados'), t('How many followers each account has and how many of them have a check mark.', 'Cuántos seguidores tiene cada cuenta y cuántos de ellos están verificados.')],
      ['arrival', t('Order of arrival', 'Orden de llegada'), t('The followers of each account from left to right as X gave them, and how recent each one is. X usually gives the latest followers first, but doesn’t promise it. Several new ones in a row are worth a look.', 'Los seguidores de cada cuenta, de izquierda a derecha como los dio X, y qué tan nueva es cada uno. X suele dar primero a los últimos en seguir, pero no lo asegura. Varias cuentas nuevas seguidas merecen una mirada.')],
      ['alike', t('Map of what is alike', 'Mapa de parecidos'), t('It joins those with the same link, biography, name, mention, location or creation day, even if they don’t follow each other. Click on a label to choose them.', 'Une a quienes tienen igual el enlace, la biografía, el nombre, una mención, la ubicación o el día de creación, aunque no se sigan. Pulsa una etiqueta para elegirlos.')],
      ['traits', t('Traits together', 'Rasgos juntos'), t('How many have each combination. One trait alone says little; click on a row to see who has them.', 'Cuántos tienen cada combinación. Un rasgo solo dice poco; pulsa una fila para ver quiénes son.')],
      ['words', t('Words and emojis', 'Palabras y emojis'), t('What two or more profiles repeat in their biography.', 'Lo que dos o más perfiles repiten en su biografía.')],
      ['groups', t('Compare groups', 'Comparar grupos'), t('The followers you got for each account, side by side. Click on a percentage to see who they are.', 'Los seguidores que trajiste de cada cuenta, lado a lado. Pulsa un porcentaje para ver quiénes son.')],
      ['starred', t('Highlighted', 'Destacados'), t('Only the ones you highlighted: how they are joined, and one card each to compare them.', 'Solo los que destacaste: cómo se unen, y una ficha de cada uno para compararlos.')],
      ['pending', t('To look at', 'Por mirar'), t('The suggestions, one at a time. You decide.', 'Las sugerencias, una por una. Tú decides.')],
      ['gallery', t('Gallery', 'Galería'), t('Photos, names and biographies at a glance.', 'Fotos, nombres y biografías de un vistazo.')],
      ['week', t('The week', 'La semana'), t('How many tweets each one posted, hour by hour, on the same dates. Those that post at the same time line up.', 'Cuántos tuits publicó cada quien, hora por hora, en las mismas fechas. Los que publican a la vez quedan alineados.')],
      ['clock', t('Hours of the day', 'Horas del día'), t('At what hours each one posts. Those with the same busiest hour are together.', 'A qué horas publica cada quien. Los que tienen la misma hora fuerte quedan juntos.')],
      ['amplified', t('Who they amplify', 'A quién amplifican'), t('The accounts they repost, answer or quote. First, those several of them have in common.', 'Las cuentas que repostean, responden o citan. Primero, las que varios tienen en común.')],
      ['repeated', t('What they repeat', 'Qué repiten'), t('Hashtags and links of their latest tweets. Sharing one can be a coincidence.', 'Hashtags y enlaces de sus últimos tuits. Compartir uno puede ser casualidad.')],
      ['topics', t('Topics and groups', 'Temas y grupos'), t('What you asked X about: words, mentions, answers, lists and organizations. Each dot is a tweet.', 'Lo que le preguntaste a X: palabras, menciones, respuestas, listas y organizaciones. Cada punto es un tuit.')],
      ['times', t('Hour of the reposts', 'Hora de los reposts'), t('When each one reposted. Many within a few seconds are worth a look, but it can be a coincidence.', 'Cuándo reposteó cada quien. Muchos en pocos segundos merecen una mirada, pero puede ser casualidad.')],
      ['lists', t('Lists in common', 'Listas en común'), t('Public lists where they are. First, those that several share.', 'Listas públicas donde están. Primero, las que varios comparten.')],
      ['places', t('Locations', 'Ubicaciones'), t('Where each profile says it is, most repeated first. Each one writes what it wants: it can be false.', 'Dónde dice estar cada perfil, de la más repetida a la menos. Cada quien escribe lo que quiere: puede ser falso.')],
      ['shared', t('In common', 'En común'), t('What two or more profiles have exactly alike. Sharing something can be a coincidence.', 'Lo que dos o más perfiles tienen exactamente igual. Compartir algo puede ser casualidad.')],
    ];
    const here = sectionOf(chart);
    this.state.last[here] = chart;
    const sections: Record<SectionId, string> = { when: t('When they were born', 'Cuándo nacieron'), how: t('How they behave', 'Cómo se comportan'), posting: t('What they post', 'Qué publican'), alike: t('What they share', 'Qué comparten'), who: t('Who they are', 'Quiénes son') };
    this.head.replaceChildren(
      h(
        'div',
        { class: 'segmented', role: 'group', 'aria-label': t('What to look at', 'Qué mirar') },
        ...(Object.keys(SECTIONS) as SectionId[]).map((id) => h('button', { type: 'button', 'data-section': id, 'aria-pressed': String(id === here), onclick: () => this.openChart(this.state.last[id] ?? SECTIONS[id][0], `[data-section="${id}"]`) }, sections[id])),
      ),
      h(
        'div',
        { class: 'chart-tabs', role: 'group', 'aria-label': sections[here] },
        ...SECTIONS[here].map((id) => h('button', { type: 'button', 'data-chart': id, 'aria-pressed': String(id === chart), onclick: () => this.openChart(id, `[data-chart="${id}"]`) }, names.find(([x]) => x === id)![1])),
      ),
      h('p', { class: 'patterns-about' }, names.find(([id]) => id === chart)![2]),
    );
  }

  private openChart(chart: ChartId, focus: string): void {
    this.state.chart = chart;
    this.zoom = this.drawn = null;
    this.draw();
    this.head.querySelector<HTMLElement>(focus)?.focus();
  }

  private closeMenu(): void {
    this.menu = null;
    for (const el of this.filterBar.querySelectorAll('details')) el.open = false;
  }

  /** A profile that isn't on screen can't stay chosen: a category would reach it unseen. */
  private keepSeen(): void {
    const seen = new Set(this.seen.map((p) => p.id));
    for (const id of [...this.state.chosen]) if (!seen.has(id)) this.state.chosen.delete(id);
  }

  private setFilters(change: Partial<Filters>): void {
    Object.assign(this.state.filters, change);
    this.zoom = this.drawn = null;
    this.keepSeen();
    this.changed();
  }

  private drawFilters(): void {
    const { filters } = this.state;
    const { profiles } = this.data!;
    // Counted without the relation itself, so each choice says what it would show.
    const rest = applyFilters(profiles, { ...filters, relation: null }, this.posts, this.data!.follows);
    const names: [Relation, string][] = [
      ['far-more', t('Follows 10 or more per follower', 'Sigue a 10 o más por cada seguidor')],
      ['more', t('Follows 2 to 10 per follower', 'Sigue de 2 a 10 por cada seguidor')],
      ['similar', t('Similar numbers', 'Cantidades parecidas')],
      ['fewer', t('Has twice the followers or more', 'Tiene el doble de seguidores o más')],
    ];
    const relation = h('select', { class: 'input' }, h('option', { value: '' }, t(`All (${rest.length})`, `Todas (${rest.length})`)), ...names.map(([id, name]) => h('option', { value: id }, `${name} (${rest.filter((p) => relationOf(p) === id).length})`)));
    relation.value = filters.relation ?? '';
    relation.addEventListener('change', () => {
      this.setFilters({ relation: (relation.value || null) as Relation | null });
      this.drawFilters();
      this.filterBar.querySelector('select')?.focus();
    });
    const least = h('input', { class: 'input', type: 'number', min: '0', step: '1', inputmode: 'numeric', value: String(filters.minFollowers) });
    // Only on change: redrawing while typing would take the cursor away.
    least.addEventListener('change', () => {
      this.setFilters({ minFollowers: Math.max(0, Math.floor(Number(least.value) || 0)) });
      this.drawFilters();
    });
    const post = h('select', { class: 'input patterns-post' }, h('option', { value: '' }, t('Any', 'Todos')), ...this.data!.posts.map((x) => h('option', { value: x.id }, x.name)), ...this.data!.topics.filter((x) => peopleOf(x.topic).length).map((x) => h('option', { value: x.topic.id }, x.name)));
    post.value = filters.post ?? '';
    post.addEventListener('change', () => {
      this.setFilters({ post: post.value || null });
      this.drawFilters();
      this.filterBar.querySelector<HTMLElement>('.patterns-post')?.focus();
    });
    const starred = h('input', { type: 'checkbox' });
    starred.checked = filters.starred;
    starred.addEventListener('change', () => {
      this.setFilters({ starred: starred.checked });
      this.drawFilters();
      this.filterBar.querySelector<HTMLElement>('.filter-menu.filters [type=checkbox]')?.focus();
    });
    const extras = h('input', { type: 'checkbox', class: 'only-extras' });
    extras.checked = filters.extras;
    extras.addEventListener('change', () => {
      this.setFilters({ extras: extras.checked });
      this.drawFilters();
      this.filterBar.querySelector<HTMLElement>('.only-extras')?.focus();
    });
    const { groups } = this.data!;
    const group = (g: (typeof groups)[number]) => {
      const box = h('input', { type: 'checkbox', 'data-id': g.id });
      box.checked = filters.groups.includes(g.id);
      box.addEventListener('change', () => {
        this.setFilters({ groups: box.checked ? [...filters.groups, g.id] : filters.groups.filter((id) => id !== g.id) });
        this.drawFilters();
        this.filterBar.querySelector<HTMLElement>(`[data-id="${g.id}"]`)?.focus();
      });
      return h('label', { class: 'patterns-group' }, box, h('span', {}, g.name), h('b', {}, g.count));
    };
    const menu = (id: 'groups' | 'filters', name: string, on: boolean, ...children: Child[]) => {
      const el = h('details', { class: `filter-menu ${id}${on ? ' on' : ''}`, open: this.menu === id }, h('summary', {}, name, icon('expandMore', 14)), h('div', { class: 'filter-panel' }, ...children));
      el.addEventListener('toggle', () => {
        if (!el.isConnected) return;
        if (el.open) {
          this.menu = id;
          for (const other of this.filterBar.querySelectorAll('details')) if (other !== el) other.open = false;
        } else if (this.menu === id) this.menu = null;
      });
      return el;
    };
    const some = filters.groups;
    const count = [filters.relation, filters.minFollowers, filters.starred, filters.post, filters.extras].filter(Boolean).length;
    this.filterBar.replaceChildren(
      ...(groups.length > 1
        ? [menu(
            'groups',
            !some.length ? t('All accounts', 'Todas las cuentas') : some.length === 1 ? groups.find((g) => g.id === some[0])!.name : t(`${some.length} accounts`, `${some.length} cuentas`),
            some.length > 0,
            h('p', { class: 'muted small' }, t('The account itself plus the followers you got for it.', 'La cuenta misma más los seguidores que trajiste de ella.')),
            ...[...groups].sort((a, b) => Number(b.id === this.data!.head) - Number(a.id === this.data!.head) || b.count - a.count).map(group),
          )]
        : []),
      menu(
        'filters',
        count ? t(`Filters (${count})`, `Filtros (${count})`) : t('Filters', 'Filtros'),
        count > 0,
        h('label', {}, h('span', {}, t('Following and followers', 'Seguidos y seguidores')), relation),
        h('label', {}, h('span', {}, t('Followers, at least', 'Seguidores, mínimo')), least),
        ...(post.options.length > 1 ? [h('label', {}, h('span', {}, this.data!.topics.length ? t('Reposted, or are in a topic', 'Repostearon, o están en un tema') : t('Reposted', 'Repostearon')), post)] : []),
        h('label', { class: 'inline' }, starred, t('Only highlighted', 'Solo destacados'), ` (${profiles.filter((p) => p.starred).length})`),
        h('label', { class: 'inline' }, extras, t('Only with data on what they post', 'Solo con datos de lo que publican'), ` (${profiles.filter(hasExtras).length})`),
      ),
      ...(hasFilters(filters) ? [h('button', { class: 'btn small', type: 'button', onclick: () => {
        this.setFilters(noFilters());
        this.drawFilters();
      } }, t('Remove filters', 'Quitar filtros'))] : []),
    );
  }

  // ------------------------------------------------------------------ Chart

  private range(all: Spot[]): Range {
    const xs = all.map((s) => s.x);
    const ys = all.map((s) => s.y);
    const wide = (lo: number, hi: number, least: number, room: number) => {
      const extra = Math.max((least - (hi - lo)) / 2, (hi - lo) * room);
      return [lo - extra, hi + extra];
    };
    const { chart } = this.state;
    if (chart === 'created' || chart === 'hours') {
      const [x0, x1] = wide(Math.min(...xs), Math.max(...xs), 30 * DAY, 0.02);
      if (chart === 'hours') return { x0, x1, y0: -0.8, y1: 24.8 };
      return { x0, x1, y0: 0, y1: 1 };
    }
    const [x0, x1] = wide(Math.min(...xs), Math.max(...xs), 1, 0.05);
    const [y0, y1] = wide(Math.min(...ys), Math.max(...ys), 1, 0.06);
    return { x0, x1, y0, y1 };
  }

  private ticks(range: Range, width: number): { x: Tick[]; y: Tick[] } {
    const inside = (list: Tick[], lo: number, hi: number) => list.filter((k) => k.at >= lo && k.at <= hi);
    const { chart } = this.state;
    if (chart === 'created') return { x: dateTicks(range.x0, range.x1, Math.max(2, Math.floor(width / 95))), y: [] };
    if (chart === 'hours') {
      const hours = range.y1 - range.y0 > 8 ? 6 : 1;
      return { x: dateTicks(range.x0, range.x1, Math.max(2, Math.floor(width / 95))), y: inside(Array.from({ length: 24 / hours + 1 }, (_, i) => ({ at: i * hours, label: `${i * hours}:00` })), range.y0, range.y1) };
    }
    const rates = [0, 0.1, 1, 10, 100, 1000].map((v) => ({ at: rateAxis(v), label: new Intl.NumberFormat(getLang()).format(v) }));
    if (chart === 'recent') return { x: inside(rates, range.x0, range.x1), y: inside(rates, range.y0, range.y1) };
    if (chart === 'rhythm') {
      const ages: [number, string][] = [[1, t('1 day', '1 día')], [7, t('1 week', '1 semana')], [30, t('1 month', '1 mes')], [182, t('6 months', '6 meses')], [730, t('2 years', '2 años')], [1826, t('5 years', '5 años')], [5479, t('15 years', '15 años')]];
      return {
        x: inside(ages.map(([d, label]) => ({ at: ageAxis(d), label })), range.x0, range.x1),
        y: inside(rates, range.y0, range.y1),
      };
    }
    const counts = [0, 10, 100, 1000, 10_000, 100_000, 1e6, 1e7, 1e8].map((v) => ({ at: countAxis(v), label: new Intl.NumberFormat(getLang(), v >= 10_000 ? { notation: 'compact' } : {}).format(v) }));
    return { x: inside(counts, range.x0, range.x1), y: inside(counts, range.y0, range.y1) };
  }

  private drawChart(): void {
    const data = this.data;
    const { chart, chosen } = this.state;
    this.el.classList.toggle('full', FULL.includes(chart));
    this.el.classList.toggle('no-bar', chart === 'starred' || chart === 'pending' || chart === 'groups');
    this.plot.classList.toggle('shared', !isPlotted(chart));
    const w = this.plot.clientWidth;
    const hgt = this.plot.clientHeight;
    if (!data || w < 50 || hgt < 50) return;
    this.tip.hidden = true;
    if (!isPlotted(chart)) {
      this.spots = [];
      const top = this.shownChart === chart ? this.plot.scrollTop : 0;
      this.shownChart = chart;
      if (chart === 'places') this.drawPlaces();
      else if (chart === 'words') this.drawWords();
      else if (chart === 'shared') this.drawShared();
      else this.plot.replaceChildren(this.view(chart, w - 14, hgt));
      this.plot.scrollTop = top;
      return;
    }
    this.shownChart = chart;
    const all = spotsFor(chart, this.seen);
    if (!all.length) {
      this.spots = [];
      this.plot.replaceChildren(h('p', { class: 'muted patterns-empty' }, this.seen.length ? (chart === 'recent' ? t('Nothing to compare yet: a profile has to come from X on two dates at least a day apart. It happens by itself when it appears again in a request, or when you update it.', 'Todavía no hay qué comparar: un perfil tiene que llegar de X en dos fechas con al menos un día de diferencia. Pasa solo cuando vuelve a salir en una consulta, o cuando lo actualizas.') : chart === 'likes' || chart === 'media' || chart === 'verified' ? t('None of these profiles has this yet: they came before the app kept it. It will come when you get or update a profile.', 'Ninguno de estos perfiles tiene esto todavía: llegaron antes de que la app lo guardara. Vendrá cuando traigas o actualices un perfil.') : t('No profile has this information.', 'Ningún perfil tiene esta información.')) : t('No profile passes these filters.', 'Ningún perfil cumple estos filtros.')));
      return;
    }
    const range = this.zoom ?? this.range(all);
    const shown = all.filter((s) => s.x >= range.x0 && s.x <= range.x1 && s.y >= range.y0 && s.y <= range.y1);
    const right = w - PAD.right;
    const bottom = hgt - PAD.bottom;
    const px = (x: number) => PAD.left + ((x - range.x0) / (range.x1 - range.x0)) * (right - PAD.left);
    const py = (y: number) => bottom - ((y - range.y0) / (range.y1 - range.y0)) * (bottom - PAD.top);

    let r = shown.length > 300 ? 5 : shown.length > 120 ? 8 : 12;
    if (chart === 'created') {
      const xs = shown.map((s) => px(s.x));
      let ys = pile(xs, r);
      while (r > 3 && Math.max(0, ...ys) + 2 * r > bottom - PAD.top) ys = pile(xs, --r);
      this.spots = shown.map((spot, i) => ({ spot, cx: xs[i], cy: bottom - r - 3 - ys[i] }));
    } else this.spots = shown.map((spot) => ({ spot, cx: px(spot.x), cy: py(spot.y) }));

    const ticks = this.ticks(range, right - PAD.left);
    const axes = svg('g', { class: 'axes' });
    for (const k of ticks.y) axes.append(svg('line', { class: 'grid', x1: PAD.left, x2: right, y1: py(k.at), y2: py(k.at) }), svg('text', { x: PAD.left - 8, y: py(k.at), dy: '0.35em', 'text-anchor': 'end' }, k.label));
    for (const k of ticks.x) axes.append(svg('line', { class: chart === 'created' ? 'tick' : 'grid', x1: px(k.at), x2: px(k.at), y1: chart === 'created' ? bottom : PAD.top, y2: bottom + (chart === 'created' ? 5 : 0) }), svg('text', { x: px(k.at), y: bottom + 17, 'text-anchor': 'middle' }, k.label));
    axes.append(svg('line', { class: 'base', x1: PAD.left, x2: right, y1: bottom, y2: bottom }));
    const titles: Partial<Record<ChartId, [string, string]>> = {
      created: [t('Date the account was created', 'Fecha en que se creó la cuenta'), ''],
      rhythm: [t('Age of the account', 'Antigüedad de la cuenta'), t('Posts per day', 'Publicaciones por día')],
      following: [t('Followers', 'Seguidores'), t('Following', 'Seguidos')],
      likes: [t('Posts', 'Publicaciones'), t('Likes given', 'Likes que ha dado')],
      hours: [t('Date the account was created', 'Fecha en que se creó la cuenta'), t('Time (UTC)', 'Hora (UTC)')],
      recent: [t('Posts per day, on average', 'Publicaciones por día, en promedio'), t('Posts per day, lately', 'Publicaciones por día, últimamente')],
      media: [t('Posts', 'Publicaciones'), t('Photos and videos', 'Fotos y videos')],
      verified: [t('Followers', 'Seguidores'), t('Verified followers', 'Seguidores verificados')],
    };
    const [across, up] = titles[chart]!;
    axes.append(svg('text', { class: 'axis-name', x: right, y: hgt - 6, 'text-anchor': 'end' }, across));
    if (up) axes.append(svg('text', { class: 'axis-name', x: 6, y: 11 }, up));
    if (chart === 'following' || chart === 'likes' || chart === 'recent') {
      const lo = Math.max(range.x0, range.y0);
      const hi = Math.min(range.x1, range.y1);
      if (hi > lo) {
        axes.append(svg('line', { class: 'even', x1: px(lo), y1: py(lo), x2: px(hi), y2: py(hi) }));
        axes.append(svg('text', { class: 'even-name', x: px(hi) - 4, y: py(hi) + 34, 'text-anchor': 'end' }, t('same number', 'la misma cantidad')));
      }
    }

    const byId = new Map(data.profiles.map((p) => [p.id, p]));
    const marks = svg('g', { class: `marks${chosen.size ? ' choosing' : ''}` });
    // Chosen ones and the profile in the panel go on top.
    const rank = (id: string) => (id === data.focus ? 2 : chosen.has(id) ? 1 : 0);
    for (const { spot, cx, cy } of [...this.spots].sort((a, b) => rank(a.spot.id) - rank(b.spot.id))) {
      const p = byId.get(spot.id)!;
      const g = svg('g', { class: `mark${chosen.has(p.id) ? ' chosen' : ''}${p.id === data.focus ? ' current' : ''}`, transform: `translate(${cx.toFixed(1)},${cy.toFixed(1)})` });
      g.dataset.id = p.id;
      const dot = svg('circle', { r });
      const own = data.categories.filter((c) => p.categories.includes(c.id)).map((c) => c.color);
      if (own.length) g.style.setProperty('--mark', own[0]);
      g.append(dot);
      if (own.length > 1) g.append(svg('g', { class: 'pie', transform: `scale(${r})` }, ...pieSlices(own)));
      const rim = own.length > 1 ? 3 : 2;
      if (data.photos && p.photo && r >= 8) {
        const image = svg('image', { href: largerPhoto(p.photo), x: rim - r, y: rim - r, width: 2 * (r - rim), height: 2 * (r - rim), 'clip-path': 'url(#patterns-round)', preserveAspectRatio: 'xMidYMid slice' });
        image.addEventListener('error', () => image.remove());
        g.append(image);
      }
      if (p.starred) g.append(svg('text', { class: 'mark-star', x: r * 0.7, y: -r * 0.45, 'text-anchor': 'middle' }, '★'));
      marks.append(g);
    }
    const brush = svg('rect', { class: 'brush', visibility: 'hidden' });
    const root = svg('svg', { width: w, height: hgt, role: 'img', 'aria-label': `${[across, up].filter(Boolean).join(' / ')}. ${t('The list below has the same information.', 'La lista de abajo tiene la misma información.')}` }, svg('defs', {}, svg('clipPath', { id: 'patterns-round', clipPathUnits: 'objectBoundingBox' }, svg('circle', { cx: 0.5, cy: 0.5, r: 0.5 }))), axes, marks, brush);
    this.plot.replaceChildren(root, this.tip);
    this.listen(root, brush, r, { px, py, range, right, bottom });
  }

  /** The views made of cards, rows or small maps. */
  private view(chart: ChartId, width: number, height: number): HTMLElement {
    const stage: Stage = {
      data: this.data!,
      seen: this.seen,
      chosen: this.state.chosen,
      width,
      height,
      onSelect: (id) => this.host.onSelect(id),
      onStar: (id) => this.again(() => this.host.onStar(id)),
      onSeen: (id) => this.again(() => this.host.onSeen(id)),
      choose: (ids, on, e) => this.choose(ids, on, e),
      gallery: (ids) => this.gallery(ids),
      barRow: (name, ids, most) => this.barRow(name, ids, most),
      knows: (name) => this.data!.profiles.some((p) => p.username.toLowerCase() === name.toLowerCase()),
      onMention: (name) => this.host.onMention(name),
      onWords: (words) => this.host.onWords(words),
      onList: (list) => this.host.onList(list),
      onTopic: (topic) => this.host.onTopic(topic),
      onDropTopic: (id) => this.host.onDropTopic(id),
      onPost: (id) => this.host.onPost(id),
    };
    if (chart === 'amplified')
      return amplifiedView(stage, this.state.amplified, (kind) => {
        this.state.amplified = kind;
        this.again(() => this.drawChart());
      });
    if (chart === 'repeated')
      return repeatedView(stage, this.state.repeated, (what) => {
        this.state.repeated = what;
        this.again(() => this.drawChart());
      });
    if (chart === 'pending')
      return pendingView(stage, this.state.pendingAt, (to) => {
        this.state.pendingAt = to;
        this.again(() => this.drawChart());
      });
    return { arrival: arrivalView, alike: alikeView, traits: traitsView, groups: groupsView, starred: starredView, gallery: galleryView, week: weekView, clock: clockView, topics: topicsView, times: timesView, lists: listsView }[chart as 'gallery'](stage);
  }

  /** Do something that draws the view again, and leave the keyboard where it was. */
  private again(change: () => void): void {
    const all = () => [...this.plot.querySelectorAll<HTMLElement>('button')];
    const at = all().indexOf(document.activeElement as HTMLElement);
    change();
    if (at >= 0) all()[Math.min(at, all().length - 1)]?.focus({ preventScroll: true });
  }

  private gallery(ids: string[]): void {
    this.state.chosen.clear();
    for (const id of ids) this.state.chosen.add(id);
    this.openChart('gallery', '[data-chart="gallery"]');
  }

  /** Choose a group from a list, or stop choosing it. With Shift or Ctrl it's added to the rest. */
  private choose(ids: string[], on: boolean, e: MouseEvent | KeyboardEvent): void {
    const { chosen } = this.state;
    if (!(e.shiftKey || e.ctrlKey || e.metaKey)) chosen.clear();
    for (const id of ids) if (on) chosen.delete(id); else chosen.add(id);
    this.again(() => this.changed());
  }

  /** A row with a bar; pressing it chooses those profiles. */
  private barRow(name: string, ids: string[], most: number, muted = false): HTMLElement {
    const on = ids.every((id) => this.state.chosen.has(id));
    const bar = h('span', { class: 'place-bar', 'aria-hidden': 'true' });
    if (!muted) bar.style.width = `${(100 * ids.length) / most}%`;
    return h('li', {}, h('button', { class: `place${muted ? ' muted' : ''}`, type: 'button', 'aria-pressed': String(on), title: name, onclick: (e: MouseEvent) => this.choose(ids, on, e) }, h('span', { class: 'place-name' }, name), h('span', { class: 'place-track' }, bar), h('b', {}, ids.length)));
  }

  private drawWords(): void {
    const { emojis } = this.state;
    const words = commonWords(this.seen, emojis);
    const mode = (on: boolean, name: string) =>
      h('button', { type: 'button', 'aria-pressed': String(emojis === on), onclick: () => {
        this.state.emojis = on;
        this.again(() => this.drawWords());
      } }, name);
    const MOST = 150;
    this.plot.replaceChildren(
      h(
        'div',
        { class: 'shared-list' },
        h('div', { class: 'place-tools' }, h('div', { class: 'segmented', role: 'group', 'aria-label': t('What to count', 'Qué contar') }, mode(false, t('Words', 'Palabras')), mode(true, 'Emojis')), h('p', { class: 'muted small' }, t(`${words.length} repeated`, `${words.length} repetidos`), words.length > MOST ? t(`, the first ${MOST} here`, `, aquí los primeros ${MOST}`) : '')),
        words.length ? h('ul', { class: `places${emojis ? ' emojis' : ''}` }, ...words.slice(0, MOST).map((x) => this.barRow(x.name, x.ids, words[0].ids.length))) : h('p', { class: 'muted' }, t('Nothing is repeated.', 'No se repite nada.')),
      ),
    );
  }

  /** Every location, repeated or not. */
  private drawPlaces(): void {
    const { places, blank, unknown } = placesOf(this.seen, this.state.placeParts, getLang());
    const most = Math.max(1, ...places.map((x) => x.ids.length));
    const row = (name: string, ids: string[], muted = false) => this.barRow(name, ids, most, muted);
    const list = h('ul', { class: 'places' });
    const about = h('p', { class: 'muted small', 'aria-live': 'polite' });
    const fill = () => {
      const q = foldText(this.state.placeSearch.trim());
      const found = q ? places.filter((x) => foldText(x.name).includes(q)) : places;
      list.replaceChildren(
        ...found.map((x) => row(x.name, x.ids)),
        ...(!q && blank.length ? [row(t('No location', 'Sin ubicación'), blank, true)] : []),
        ...(!q && unknown.length ? [row(t('Not known yet', 'Sin dato todavía'), unknown, true)] : []),
      );
      const n = found.length;
      about.textContent = q && !n ? t('No location has that.', 'Ninguna ubicación tiene eso.') : n === 1 ? t('1 location', '1 ubicación') : t(`${n} locations`, `${n} ubicaciones`);
    };
    const search = h('input', { class: 'input', type: 'search', placeholder: t('Search a location', 'Buscar una ubicación'), 'aria-label': t('Search a location', 'Buscar una ubicación'), value: this.state.placeSearch });
    search.addEventListener('input', () => {
      this.state.placeSearch = search.value;
      fill();
    });
    fill();
    const mode = (parts: boolean, name: string) =>
      h('button', { type: 'button', 'aria-pressed': String(this.state.placeParts === parts), onclick: () => {
        this.state.placeParts = parts;
        this.drawPlaces();
        this.plot.querySelector<HTMLElement>('.place-tools [aria-pressed="true"]')?.focus();
      } }, name);
    this.plot.replaceChildren(
      h(
        'div',
        { class: 'shared-list' },
        h('div', { class: 'place-tools' }, h('div', { class: 'segmented', role: 'group', 'aria-label': t('How to group', 'Cómo agrupar') }, mode(true, t('By place', 'Por lugar')), mode(false, t('As written', 'Como la escribieron'))), search, about),
        this.state.placeParts ? h('p', { class: 'muted small' }, t('“Bogotá, Colombia” counts in Bogotá and in Colombia, so the numbers can add up to more than your profiles.', '“Bogotá, Colombia” cuenta en Bogotá y en Colombia: por eso la suma puede dar más que tus perfiles.')) : null,
        list,
        unknown.length ? h('p', { class: 'muted small' }, t(`${unknown.length} profiles came before the app kept locations. It will come when you get or update them.`, `${unknown.length} perfiles llegaron antes de que la app guardara la ubicación. Vendrá cuando los vuelvas a traer o los actualices.`)) : null,
      ),
    );
  }

  private drawShared(): void {
    const groups = sharedGroups(this.seen);
    const { chosen } = this.state;
    const titles: Record<SharedKind, string> = {
      link: t('Same link', 'El mismo enlace'),
      bio: t('Same biography', 'La misma biografía'),
      name: t('Same name', 'El mismo nombre'),
      day: t('Created the same day', 'Creadas el mismo día'),
      tag: t('Same mention or hashtag in the biography', 'La misma mención o etiqueta en la biografía'),
      location: t('Same location', 'La misma ubicación'),
      digits: t('Username', 'Usuario'),
      'no-photo': t('Photo', 'Foto'),
      'no-banner': t('Header picture', 'Portada'),
    };
    const label = (g: Shared) =>
      g.kind === 'day' ? new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(g.value))
      : g.kind === 'digits' ? t('Ends in 5 or more digits', 'Termina en 5 o más números')
      : g.kind === 'no-photo' ? t('X’s default photo', 'La foto que X pone por defecto')
      : g.kind === 'no-banner' ? t('No header picture', 'Sin portada')
      : g.value.length > 70 ? `${g.value.slice(0, 69)}…` : g.value;
    const button = (g: Shared) => {
      const on = g.ids.every((id) => chosen.has(id));
      return h('button', { class: 'chip shared-group', type: 'button', 'aria-pressed': String(on), title: g.value || undefined, onclick: (e: MouseEvent) => this.choose(g.ids, on, e) }, h('span', {}, label(g)), h('b', {}, g.ids.length));
    };
    const kinds = [...new Set(groups.map((g) => g.kind))];
    const old = this.seen.filter((p) => !p.extra).length;
    this.plot.replaceChildren(
      h(
        'div',
        { class: 'shared-list' },
        groups.length ? null : h('p', { class: 'muted' }, t('These profiles have nothing exactly alike.', 'Estos perfiles no tienen nada exactamente igual.')),
        ...kinds.map((kind) => {
          const list = groups.filter((g) => g.kind === kind);
          return h('section', {}, h('h3', { class: 'section-label' }, titles[kind]), h('div', { class: 'chips' }, ...list.slice(0, 30).map(button)), list.length > 30 ? h('p', { class: 'muted small' }, t(`And ${list.length - 30} smaller groups.`, `Y ${list.length - 30} grupos más pequeños.`)) : null);
        }),
        old ? h('p', { class: 'muted small' }, t(`${old} profiles came before the app kept links, locations and header pictures, so those aren’t compared for them.`, `${old} perfiles llegaron antes de que la app guardara enlaces, ubicaciones y portadas: en ellos eso no se compara.`)) : null,
      ),
    );
  }

  private nearest(x: number, y: number, r: number): string | null {
    let best: string | null = null;
    let least = r + 5;
    for (const { spot, cx, cy } of this.spots) {
      const d = Math.hypot(cx - x, cy - y);
      if (d < least) [best, least] = [spot.id, d];
    }
    return best;
  }

  private listen(root: SVGSVGElement, brush: SVGRectElement, r: number, scale: { px: (x: number) => number; py: (y: number) => number; range: Range; right: number; bottom: number }): void {
    const at = (e: PointerEvent) => {
      const box = root.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    let from: { x: number; y: number } | null = null;
    let moved = false;
    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      from = at(e);
      moved = false;
      root.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    const rect = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    root.addEventListener('pointermove', (e) => {
      const now = at(e);
      if (from) {
        const box = rect(from, now);
        moved ||= box.w > 4 || box.h > 4;
        if (!moved) return;
        this.tip.hidden = true;
        for (const [k, v] of Object.entries({ x: box.x, y: box.y, width: box.w, height: box.h, visibility: 'visible' })) brush.setAttribute(k, String(v));
        return;
      }
      const id = this.nearest(now.x, now.y, r);
      root.style.cursor = id ? 'pointer' : 'crosshair';
      this.showTip(id, now.x, now.y);
    });
    root.addEventListener('pointerleave', () => (this.tip.hidden = true));
    root.addEventListener('pointercancel', () => {
      from = null;
      brush.setAttribute('visibility', 'hidden');
    });
    root.addEventListener('pointerup', (e) => {
      if (!from) return;
      const start = from;
      const end = at(e);
      from = null;
      const add = e.shiftKey || e.ctrlKey || e.metaKey;
      const { chosen } = this.state;
      if (!moved) {
        const id = this.nearest(end.x, end.y, r);
        if (id && add) {
          if (!chosen.delete(id)) chosen.add(id);
          this.changed();
        } else if (id) this.host.onSelect(id);
        else if (chosen.size && !add) this.clear();
        return;
      }
      const box = rect(start, end);
      if (!add) chosen.clear();
      for (const { spot, cx, cy } of this.spots) if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) chosen.add(spot.id);
      const { range, right, bottom } = scale;
      const ux = (x: number) => range.x0 + ((Math.min(right, Math.max(PAD.left, x)) - PAD.left) / (right - PAD.left)) * (range.x1 - range.x0);
      const uy = (y: number) => range.y0 + ((bottom - Math.min(bottom, Math.max(PAD.top, y))) / (bottom - PAD.top)) * (range.y1 - range.y0);
      const now = Date.now();
      this.drawn = this.state.chart === 'created' ? { ...range, x0: ux(box.x), x1: Math.max(ux(box.x), Math.min(now, ux(box.x + box.w))) } : { x0: ux(box.x), x1: ux(box.x + box.w), y0: uy(box.y + box.h), y1: uy(box.y) };
      if (this.drawn.x1 - this.drawn.x0 < (this.state.chart === 'created' || this.state.chart === 'hours' ? DAY / 24 : 0.02) || this.drawn.y1 - this.drawn.y0 < 0.02) this.drawn = null;
      this.changed();
    });
  }

  private clear(): void {
    this.state.chosen.clear();
    this.drawn = null;
    this.changed();
  }

  private showTip(id: string | null, x: number, y: number): void {
    const p = id && this.data?.profiles.find((q) => q.id === id);
    this.tip.hidden = !p;
    if (!p) return;
    const own = this.data!.categories.filter((c) => p.categories.includes(c.id));
    const line = (label: string, value: string) => h('div', {}, h('span', {}, label), h('b', {}, value));
    this.tip.replaceChildren(
      h('strong', {}, `@${p.username}`),
      h('span', { class: 'patterns-tip-name' }, p.name),
      line(t('Created', 'Creada'), p.createdAt ? (this.state.chart === 'hours' ? `${new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' }).format(new Date(p.createdAt))} UTC` : formatDate(p.createdAt)) : '–'),
      line(t('Posts per day', 'Publicaciones por día'), rateText(postsPerDay(p))),
      ...(recentPerDay(p) === null ? [] : [line(t('Lately', 'Últimamente'), rateText(recentPerDay(p)))]),
      line(t('Following', 'Seguidos'), formatNumber(p.following)),
      line(t('Followers', 'Seguidores'), formatNumber(p.followers)),
      ...(p.extra ? [line(t('Likes given', 'Likes que ha dado'), formatNumber(p.extra.likes)), line(t('Photos and videos', 'Fotos y videos'), formatNumber(p.extra.media)), line(t('Verified followers', 'Seguidores verificados'), formatNumber(p.extra.verifiedFollowers))] : []),
      line(t('Follows per follower', 'Seguidos por seguidor'), rateText(followRatio(p))),
      ...own.map((c) => h('div', {}, h('span', {}, swatch(c.color), ' ', c.name))),
    );
    const { clientWidth: w, clientHeight: hgt } = this.plot;
    const { offsetWidth: tw, offsetHeight: th } = this.tip;
    this.tip.style.left = `${Math.max(4, x + 16 + tw > w ? x - tw - 16 : x + 16)}px`;
    this.tip.style.top = `${Math.max(4, Math.min(hgt - th - 4, y - th / 2))}px`;
  }

  // ------------------------------------------------------------------ Chosen group and list

  private drawBar(count: number): void {
    const { chosen } = this.state;
    const { profiles, categories } = this.data!;
    const seen = this.seen;
    const missing = seen.length - spotsFor(this.state.chart, seen).length;
    const filtered = hasFilters(this.state.filters);
    const used = categories.filter((c) => profiles.some((p) => chosen.has(p.id) && p.categories.includes(c.id)));
    const pick = h(
      'select',
      { class: 'input patterns-category', 'aria-label': t('Categories for the chosen profiles', 'Categorías para los perfiles elegidos') },
      h('option', { value: '' }, t('Categories…', 'Categorías…')),
      ...categories.map((c) => h('option', { value: `+${c.id}` }, t(`Add “${c.name}”`, `Agregar “${c.name}”`))),
      h('option', { value: 'new' }, t('Add a new one…', 'Agregar una nueva…')),
      ...used.map((c) => h('option', { value: `-${c.id}` }, t(`Remove “${c.name}”`, `Quitar “${c.name}”`))),
      ...(used.length > 1 ? [h('option', { value: 'none' }, t('Remove all', 'Quitar todas'))] : []),
    );
    pick.addEventListener('change', () => {
      const v = pick.value;
      pick.value = '';
      if (v) this.host.onAssign([...chosen], v === 'new' ? 'new' : v === 'none' ? null : v.slice(1), v[0] === '+');
    });
    this.bar.replaceChildren(
      h('p', { 'aria-live': 'polite' }, h('strong', {}, chosen.size ? t(`${count} chosen`, `${count} ${count === 1 ? 'elegido' : 'elegidos'}`) : t(`${count} profiles`, `${count} perfiles`)), h('span', { class: 'muted' }, chosen.size ? t(` of ${profiles.length}.`, ` de ${profiles.length}.`) : filtered ? t(` of ${profiles.length} pass the filters.`, ` de ${profiles.length} cumplen los filtros.`) : !isPlotted(this.state.chart) ? t(' you already have.', ' que ya tienes.') : t(' you already have. Drag on the chart to choose a group.', ' que ya tienes. Arrastra sobre el gráfico para elegir un grupo.'), missing ? t(` ${missing} without this information.`, ` ${missing} sin esta información.`) : '')),
      ...(chosen.size ? [pick] : []),
      ...(chosen.size && this.state.chart !== 'gallery' ? [h('button', { class: 'btn small', type: 'button', onclick: () => this.gallery([...chosen]) }, icon('image', 15), t('See their cards', 'Ver sus fichas'))] : []),
      ...(filtered && !chosen.size && count ? [h('button', { class: 'btn small', type: 'button', onclick: () => {
        for (const p of seen) chosen.add(p.id);
        this.changed();
      } }, icon('check', 15), t(`Choose these ${count}`, `Elegir estos ${count}`))] : []),
      ...(this.drawn ? [h('button', { class: 'btn small', type: 'button', onclick: () => {
        this.zoom = this.drawn;
        this.drawn = null;
        this.changed();
      } }, icon('search', 15), t('Zoom in here', 'Acercar aquí'))] : []),
      ...(this.zoom ? [h('button', { class: 'btn small', type: 'button', onclick: () => {
        this.zoom = this.drawn = null;
        this.changed();
      } }, t('See everything', 'Ver todo'))] : []),
      ...(chosen.size ? [h('button', { class: 'btn small', type: 'button', onclick: () => this.clear() }, t('Clear choice', 'Quitar selección'))] : []),
    );
  }

  private drawList(): void {
    const data = this.data;
    if (!data) return;
    const { chosen, sort, down } = this.state;
    const list = sortProfiles(chosen.size ? data.profiles.filter((p) => chosen.has(p.id)) : this.seen, sort, down, data.links);
    this.drawBar(list.length);
    const top = this.table.scrollTop;
    const heads: [SortKey, string][] = [['username', t('Profile', 'Perfil')], ['created', t('Created', 'Creada')], ['rate', t('Posts per day', 'Publicaciones por día')], ['following', t('Following', 'Seguidos')], ['followers', t('Followers', 'Seguidores')], ['ratio', t('Follows per follower', 'Seguidos por seguidor')], ['links', t('Connections', 'Conexiones')]];
    const date = new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium' });
    this.table.replaceChildren(
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...heads.map(([key, name]) =>
          h('th', { scope: 'col', class: key === 'username' ? '' : 'num', 'aria-sort': key === sort ? (down ? 'descending' : 'ascending') : undefined }, h('button', { type: 'button', onclick: () => {
            this.state.down = key === sort ? !down : key !== 'username';
            this.state.sort = key;
            this.drawList();
            this.table.querySelector<HTMLElement>('[aria-sort] button')?.focus();
          } }, name, h('span', { class: 'sort-mark', 'aria-hidden': 'true' }, key === sort ? (down ? '↓' : '↑') : ''))),
        ))),
        h('tbody', {}, ...list.map((p) => {
          const own = data.categories.filter((c) => p.categories.includes(c.id));
          const box = h('input', { type: 'checkbox', 'aria-label': t(`Choose @${p.username}`, `Elegir a @${p.username}`) });
          box.checked = chosen.has(p.id);
          box.addEventListener('change', () => {
            if (box.checked) chosen.add(p.id);
            else chosen.delete(p.id);
            this.changed();
          });
          const look = data.advice.get(p.id)?.look ?? [];
          const value = (text: string, ...kinds: Reason['kind'][]) => {
            const why = look.filter((x) => kinds.includes(x.kind)).map(reasonText).join(' ');
            return marked(text, why ? 'look' : null, why);
          };
          const lean = leanOf(p);
          const short: Partial<Record<Reason['kind'], string>> = { bio: t('same biography', 'misma biografía'), link: t('same link', 'mismo enlace'), name: t('same name', 'mismo nombre'), renamed: t('changed username', 'cambió de usuario') };
          const tags = look.flatMap((x) => {
            const text = short[x.kind];
            return !text ? [] : [h('span', { class: 'mark-value look tag', title: reasonText(x) }, text)];
          });
          const glows = data.suggested.has(p.id);
          const starName = glows ? t('Highlight (suggested)', 'Destacar (sugerido)') : t('Highlight', 'Destacar');
          return h(
            'tr',
            { class: p.id === data.focus ? 'current' : '' },
            h('td', {}, h('span', { class: 'patterns-who' }, box, h('button', { class: `star-btn only${glows ? ' suggested' : ''}`, type: 'button', 'aria-pressed': String(p.starred), 'aria-label': `${starName}: @${p.username}`, title: starName, onclick: () => this.host.onStar(p.id) }, icon('star', 15)), h('button', { class: 'link-btn', type: 'button', title: p.name, onclick: () => this.host.onSelect(p.id) }, `@${p.username}`), ...tags, ...own.map((c) => h('span', { class: 'patterns-cat' }, swatch(c.color), c.name)))),
            h('td', { class: 'num' }, value(p.createdAt ? date.format(new Date(p.createdAt)) : '–', 'day')),
            h('td', { class: 'num', title: ageDays(p) === null ? '' : t('Average since it was created', 'Promedio desde que se creó') }, value(rateText(postsPerDay(p)), 'rhythm')),
            h('td', { class: 'num' }, formatNumber(p.following)),
            h('td', { class: 'num' }, formatNumber(p.followers)),
            h('td', { class: 'num' }, marked(rateText(followRatio(p)), lean, lean ? leanText(lean) : '')),
            h('td', { class: 'num' }, value(formatNumber(data.links(p.id)), 'joins')),
          );
        })),
      ),
    );
    // What each mark means; pressing one chooses everyone who has it.
    const names: [Mark, string, (p: Profile) => boolean][] = [
      ['look', t('Reason to look at it', 'Razón para mirarlo'), (p) => !!data.advice.get(p.id)?.look.length],
      ['followed', t('Followed by many more', 'La siguen muchos más'), (p) => leanOf(p) === 'followed'],
      ['follows', t('Follows many more', 'Sigue a muchos más'), (p) => leanOf(p) === 'follows'],
    ];
    const keys = names.flatMap(([mark, name, has]) => {
      const ids = this.seen.filter(has).map((p) => p.id);
      if (!ids.length) return [];
      const on = ids.every((id) => chosen.has(id));
      return [h('button', { class: `mark-value ${mark}`, type: 'button', 'aria-pressed': String(on), title: t('See only these', 'Ver solo a estos'), onclick: (e: MouseEvent) => {
        this.choose(ids, on, e);
        this.table.scrollTop = 0;
        this.table.querySelector<HTMLElement>(`.mark-key .${mark}`)?.focus({ preventScroll: true });
      } }, name, ' ', h('b', {}, ids.length))];
    });
    if (keys.length) this.table.prepend(h('div', { class: 'mark-key' }, ...keys));
    this.table.scrollTop = top;
  }
}

/** Years, months or days: whichever gives a readable number of marks. */
function dateTicks(from: number, to: number, most: number): Tick[] {
  const start = new Date(from);
  const spans: { every: number; unit: 'day' | 'month' | 'year' }[] = [
    { every: 1, unit: 'day' }, { every: 2, unit: 'day' }, { every: 7, unit: 'day' }, { every: 14, unit: 'day' },
    { every: 1, unit: 'month' }, { every: 3, unit: 'month' }, { every: 6, unit: 'month' },
    { every: 1, unit: 'year' }, { every: 2, unit: 'year' }, { every: 5, unit: 'year' },
  ];
  const size = { day: DAY, month: 30.4 * DAY, year: 365.25 * DAY };
  const { every, unit } = spans.find((s) => (to - from) / (s.every * size[s.unit]) <= most) ?? spans[spans.length - 1];
  const format = new Intl.DateTimeFormat(getLang(), unit === 'day' ? { day: 'numeric', month: 'short' } : unit === 'month' ? { month: 'short', year: 'numeric' } : { year: 'numeric' });
  const out: Tick[] = [];
  for (let i = 0; i < 400; i++) {
    const at = unit === 'day' ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + i * every) : unit === 'month' ? new Date(start.getFullYear(), Math.floor(start.getMonth() / every) * every + i * every, 1) : new Date(Math.floor(start.getFullYear() / every) * every + i * every, 0, 1);
    if (at.getTime() > to) break;
    if (at.getTime() >= from) out.push({ at: at.getTime(), label: format.format(at) });
  }
  return out;
}
