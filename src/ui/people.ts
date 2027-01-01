import type { Advice } from '../data/advice';
import { alikeHubs, arrivals, compareGroups, GROUP_FROM, RATES, traitCombos, TRAITS, waysBetween, type RateId, type TraitId } from '../data/insights';
import type { Profile, Topic, XList } from '../data/model';
import { followRatio, postsPerDay } from '../data/patterns';
import { nodeName } from '../graph/graph';
import { overviewLayout } from '../graph/overview';
import { largerPhoto } from '../graph/renderer';
import { getLang, t } from '../i18n';
import { h, type Child } from './dom';
import { formatDate, formatNumber } from './format';
import { icon } from './icons';
import { pageLink, reasonItem, swatch } from './details';
import { rateText, type PatternsData } from './patterns';
import { svg } from './svg';

/** What the views below need from the one that shows them. */
export interface Stage {
  data: PatternsData;
  /** Those left by the filters. */
  seen: Profile[];
  chosen: Set<string>;
  width: number;
  height: number;
  onSelect(id: string): void;
  onStar(id: string): void;
  onSeen(id: string): void;
  /** Choose a group, or stop choosing it. */
  choose(ids: string[], on: boolean, e: MouseEvent | KeyboardEvent): void;
  /** See who they are, one card each. */
  gallery(ids: string[]): void;
  /** A row with a bar; pressing it chooses those profiles. */
  barRow(name: string, ids: string[], most: number): HTMLElement;
  knows(username: string): boolean;
  /** Go to an account, or offer to add it. */
  onMention(username: string): void;
  /** Offer to ask X about a hashtag, link or phrase. */
  onWords(words: string): void;
  onList(list: XList): void;
  onTopic(topic: Topic): void;
  onDropTopic(id: string): void;
  /** Offer to ask for more about a post. */
  onPost(id: string): void;
}

const empty = (text: string) => h('p', { class: 'muted patterns-empty' }, text);
const nobody = () => empty(t('No profile passes these filters.', 'Ningún perfil cumple estos filtros.'));

export function face(p: Profile, photos: boolean): HTMLElement {
  const blank = h('span', { class: 'face blank', 'aria-hidden': 'true' }, [...p.username][0]?.toUpperCase());
  if (!photos || !p.photo) return blank;
  const img = h('img', { class: 'face', src: largerPhoto(p.photo), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => img.replaceWith(blank));
  return img;
}

function star(p: Profile, s: Stage): HTMLElement {
  const name = p.starred ? t('Highlighted', 'Destacado') : t('Highlight', 'Destacar');
  return h('button', { class: `star-btn only${s.data.suggested.has(p.id) ? ' suggested' : ''}`, type: 'button', 'aria-pressed': String(p.starred), title: name, 'aria-label': `${name}: @${p.username}`, onclick: () => s.onStar(p.id) }, icon('star', 16));
}

const heading = (p: Profile, s: Stage) =>
  h('div', { class: 'card-head' }, face(p, s.data.photos), h('div', {}, h('strong', {}, p.name), h('button', { class: 'link-btn', type: 'button', title: t('See on the map', 'Ver en el mapa'), onclick: () => s.onSelect(p.id) }, `@${p.username}`)), star(p, s));

const colors = (p: Profile, s: Stage) => {
  const own = s.data.categories.filter((c) => p.categories.includes(c.id));
  return own.length ? h('p', { class: 'card-cats' }, ...own.map((c) => h('span', { class: 'patterns-cat' }, swatch(c.color), c.name))) : null;
};

/** The same rows in the same order, so several cards can be compared. */
function fullCard(p: Profile, s: Stage, ...more: Child[]): HTMLElement {
  const row = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value || '–'));
  const advice: Advice | undefined = s.data.advice.get(p.id);
  return h(
    'article',
    { class: 'card full', 'data-id': p.id },
    heading(p, s),
    colors(p, s),
    h('p', { class: 'card-bio' }, p.bio.trim() || t('No biography.', 'Sin biografía.')),
    h(
      'dl',
      {},
      row(t('Created', 'Creada'), p.createdAt ? formatDate(p.createdAt) : ''),
      row(t('Posts per day', 'Publicaciones por día'), rateText(postsPerDay(p))),
      row(t('Followers', 'Seguidores'), formatNumber(p.followers)),
      row(t('Following', 'Seguidos'), formatNumber(p.following)),
      row(t('Follows per follower', 'Seguidos por seguidor'), rateText(followRatio(p))),
      row(t('Likes given', 'Likes que ha dado'), p.extra ? formatNumber(p.extra.likes) : ''),
      row(t('Location', 'Ubicación'), p.extra?.location ?? ''),
      row(t('Link', 'Enlace'), p.extra?.link.replace(/^https?:\/\//, '') ?? ''),
    ),
    advice?.look.length ? h('ul', { class: 'card-why' }, ...advice.look.map((r) => reasonItem(r, s.data.graph, s.onSelect))) : null,
    p.notes.trim() ? h('p', { class: 'card-notes' }, h('b', {}, t('My notes: ', 'Mis notas: ')), p.notes.trim()) : null,
    ...more,
  );
}

/** Everyone at a glance: photos, names and biographies. */
export function galleryView(s: Stage): HTMLElement {
  const list = s.chosen.size ? s.data.profiles.filter((p) => s.chosen.has(p.id)) : s.seen;
  if (!list.length) return nobody();
  return h('div', { class: 'cards' }, ...list.map((p) => h('article', { class: 'card', 'data-id': p.id }, heading(p, s), colors(p, s), h('p', { class: 'card-bio' }, p.bio.trim() || h('span', { class: 'muted' }, t('No biography.', 'Sin biografía.'))))));
}

/** The suggested ones, one at a time. */
export function pendingView(s: Stage, at: number, move: (to: number) => void): HTMLElement {
  const list = s.seen.filter((p) => s.data.suggested.has(p.id));
  if (!list.length) return empty(t('Nothing left to look at: every suggestion is highlighted or already seen.', 'No queda nada por mirar: ya destacaste o viste todas las sugerencias.'));
  const i = at % list.length;
  const p = list[i];
  return h(
    'div',
    { class: 'review' },
    h('p', { class: 'muted small', 'aria-live': 'polite' }, t(`${i + 1} of ${list.length} to look at`, `${i + 1} de ${list.length} por mirar`)),
    fullCard(
      p,
      s,
      h('div', { class: 'review-links' }, pageLink(p, 'profile', 'btn small', icon('external', 15), t('On X', 'En X')), pageLink(p, 'about', 'btn small', icon('external', 15), t('About this account', 'Acerca de esta cuenta')), h('button', { class: 'btn small', type: 'button', onclick: () => s.onSelect(p.id) }, t('On the map', 'En el mapa'))),
    ),
    h(
      'div',
      { class: 'review-actions' },
      h('button', { class: 'btn primary review-star', type: 'button', onclick: () => s.onStar(p.id) }, icon('star', 16), t('Highlight', 'Destacar')),
      h('button', { class: 'btn review-seen', type: 'button', onclick: () => s.onSeen(p.id) }, icon('check', 16), t('Already seen', 'Ya lo vi')),
      list.length > 1 ? h('button', { class: 'btn review-next', type: 'button', onclick: () => move((i + 1) % list.length) }, t('Next', 'Siguiente'), icon('forward', 16)) : null,
    ),
  );
}

interface Dot {
  id: string;
  label: string;
  kind: 'person' | 'step' | 'hub';
  profile?: Profile;
  title: string;
  on?: boolean;
  press(e: MouseEvent | KeyboardEvent): void;
}

/** A small map that fits where it's put. */
function network(dots: Dot[], links: [string, string][], width: number, height: number, photos: boolean, name: string): SVGSVGElement {
  const at = overviewLayout(dots.map((d) => d.id), links);
  const xs = [...at.values()].map((p) => p.x);
  const ys = [...at.values()].map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const PADX = 70;
  const PADY = 34;
  // A few dots aren't blown up to fill everything.
  const kx = Math.min(11, (width - 2 * PADX) / Math.max(1, x1 - x0));
  const ky = Math.min(5, (height - 2 * PADY) / Math.max(1, y1 - y0));
  const px = (x: number) => width / 2 + (x - (x0 + x1) / 2) * kx;
  const py = (y: number) => height / 2 + (y - (y0 + y1) / 2) * ky;
  const root = svg('svg', { width, height, class: 'network', role: 'group', 'aria-label': name });
  for (const [a, b] of links) {
    const [p, q] = [at.get(a)!, at.get(b)!];
    root.append(svg('line', { x1: px(p.x), y1: py(p.y), x2: px(q.x), y2: py(q.y) }));
  }
  for (const d of [...dots].sort((a, b) => Number(a.kind === 'hub') - Number(b.kind === 'hub'))) {
    const p = at.get(d.id)!;
    const r = d.kind === 'person' ? (dots.length > 60 ? 9 : 14) : 5;
    const g = svg('g', { class: `net ${d.kind}${d.on ? ' on' : ''}`, transform: `translate(${px(p.x).toFixed(1)},${py(p.y).toFixed(1)})`, tabindex: 0, role: 'button', 'aria-label': d.title });
    g.dataset.id = d.id;
    g.append(svg('title', {}, d.title));
    if (d.kind === 'hub') {
      const w = Math.max(24, d.label.length * 6.4 + 14);
      g.append(svg('rect', { x: -w / 2, y: -10, width: w, height: 20, rx: 10 }), svg('text', { dy: '0.33em', 'text-anchor': 'middle' }, d.label));
    } else {
      g.append(svg('circle', { r }));
      if (photos && d.profile?.photo) {
        const image = svg('image', { href: largerPhoto(d.profile.photo), x: 2 - r, y: 2 - r, width: 2 * r - 4, height: 2 * r - 4, 'clip-path': 'url(#patterns-net)', preserveAspectRatio: 'xMidYMid slice' });
        image.addEventListener('error', () => image.remove());
        g.append(image);
      }
      if (d.label) g.append(svg('text', { y: r + 13, 'text-anchor': 'middle' }, d.label));
    }
    g.addEventListener('click', (e) => d.press(e));
    g.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      d.press(e);
    });
    root.append(g);
  }
  root.prepend(svg('defs', {}, svg('clipPath', { id: 'patterns-net', clipPathUnits: 'objectBoundingBox' }, svg('circle', { cx: 0.5, cy: 0.5, r: 0.5 }))));
  return root;
}

/** Only the highlighted: how they are joined, and one card each to compare. */
export function starredView(s: Stage): HTMLElement {
  const list = s.seen.filter((p) => p.starred);
  if (!list.length) return empty(t('Nobody is highlighted here. Open a profile and press “Highlight”.', 'Aquí no hay destacados. Abre un perfil y pulsa “Destacar”.'));
  const { graph, head } = s.data;
  const ids = [...new Set([...(head && graph.has(head) ? [head] : []), ...list.map((p) => p.id)])];
  const links = waysBetween(ids, (a, b) => graph.path(a, b));
  const own = new Set(ids);
  const dots: Dot[] = [...new Set([...ids, ...links.flat()])].map((id) => {
    const n = graph.get(id)!;
    const name = nodeName(n);
    return { id, label: name, kind: own.has(id) ? 'person' : 'step', profile: n, title: own.has(id) ? name : t(`${name}: joins them`, `${name}: los une`), press: () => s.onSelect(id) };
  });
  const joined = new Set(links.flat());
  const loose = ids.filter((id) => !joined.has(id)).length;
  const tall = Math.max(220, Math.min(380, Math.round(s.height * 0.5)));
  return h(
    'div',
    {},
    ids.length > 1 ? h('div', { class: 'network-box' }, network(dots, links, s.width, tall, s.data.photos, t('Map of the highlighted', 'Mapa de los destacados'))) : null,
    ids.length > 1 ? h('p', { class: 'muted small' }, t('The highlighted, your main profile and, smaller, whoever joins them.', 'Los destacados, tu perfil principal y, más pequeños, quienes los unen.'), loose ? t(` ${loose} not joined to the rest yet.`, ` ${loose} sin unirse al resto todavía.`) : '') : null,
    h('div', { class: 'cards wide' }, ...list.map((p) => fullCard(p, s))),
  );
}

/** Cut by whole characters, so an emoji isn't left in half. */
const shorten = (text: string): string => {
  const all = [...new Intl.Segmenter().segment(text)].map((x) => x.segment);
  return all.length > 22 ? `${all.slice(0, 21).join('').trimEnd()}…` : text;
};

/** Profiles joined by what they have alike, whoever follows whom. */
export function alikeView(s: Stage): HTMLElement {
  const { hubs, left } = alikeHubs(s.seen);
  if (!hubs.length) return empty(t('These profiles have nothing exactly alike.', 'Estos perfiles no tienen nada exactamente igual.'));
  const byId = new Map(s.seen.map((p) => [p.id, p]));
  const links: [string, string][] = hubs.flatMap((g, i) => g.ids.map((id): [string, string] => [`hub-${i}`, id]));
  const people = [...new Set(links.map(([, id]) => id))];
  const day = new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeZone: 'UTC' });
  const dots: Dot[] = [
    ...people.map((id): Dot => ({ id, label: '', kind: 'person', profile: byId.get(id), title: `@${byId.get(id)!.username}`, on: s.chosen.has(id), press: () => s.onSelect(id) })),
    ...hubs.map((g, i): Dot => {
      const value = g.kind === 'day' ? day.format(new Date(g.value)) : g.value;
      const on = g.ids.every((id) => s.chosen.has(id));
      return { id: `hub-${i}`, label: shorten(value), kind: 'hub', title: t(`${value}: ${g.ids.length} profiles`, `${value}: ${g.ids.length} perfiles`), on, press: (e) => s.choose(g.ids, on, e) };
    }),
  ];
  return h('div', {}, network(dots, links, s.width, Math.max(260, s.height - (left ? 34 : 8)), s.data.photos, t('Map of what is alike', 'Mapa de parecidos')), left ? h('p', { class: 'muted small' }, t(`${left} more things in common don’t fit here: see “In common”.`, `${left} cosas más en común no caben aquí: míralas en “En común”.`)) : null);
}

export const traitName = (id: RateId): string =>
  ({
    new: t('Under a year old', 'Menos de un año'),
    'no-bio': t('No biography', 'Sin biografía'),
    'no-photo': t('Default photo', 'Foto por defecto'),
    'no-banner': t('No header picture', 'Sin portada'),
    digits: t('Username ends in numbers', 'Usuario termina en números'),
    'follows-more': t('Follows 10 times more', 'Sigue a 10 veces más'),
  })[id];

/** Which traits come together, and in how many. */
export function traitsView(s: Stage): HTMLElement {
  const combos = traitCombos(s.seen);
  if (!combos.length) return s.seen.length ? empty(t('None of these profiles has any of these traits.', 'Ninguno de estos perfiles tiene alguno de estos rasgos.')) : nobody();
  const most = Math.max(...combos.map((c) => c.ids.length));
  const several = combos.filter((c) => c.traits.length >= 3).flatMap((c) => c.ids);
  const pressed = (ids: string[]) => ids.every((id) => s.chosen.has(id));
  const button = (ids: string[], cls: string, label: string, ...children: Child[]) => h('button', { class: cls, type: 'button', 'aria-pressed': String(pressed(ids)), 'aria-label': label, onclick: (e: MouseEvent) => s.choose(ids, pressed(ids), e) }, ...children);
  return h(
    'div',
    {},
    several.length ? h('p', {}, button(several, 'chip shared-group', t(`3 traits or more: ${several.length}`, `3 rasgos o más: ${several.length}`), t('3 traits or more', '3 rasgos o más'), h('b', {}, several.length))) : null,
    h('div', { class: 'traits-head', 'aria-hidden': 'true' }, ...TRAITS.map((id) => h('span', {}, traitName(id)))),
    h(
      'ul',
      { class: 'places' },
      ...combos.map((c) => {
        const bar = h('span', { class: 'place-bar' });
        bar.style.width = `${(100 * c.ids.length) / most}%`;
        const has = (id: TraitId) => c.traits.includes(id);
        return h('li', {}, button(c.ids, 'trait-row', `${c.traits.map(traitName).join(', ')}: ${c.ids.length}`, ...TRAITS.map((id) => h('span', { class: `trait-dot${has(id) ? ' has' : ''}` })), h('span', { class: 'place-track' }, bar), h('b', {}, c.ids.length)));
      }),
    ),
  );
}

/** The followers of each account, side by side. */
export function groupsView(s: Stage): HTMLElement {
  const rows = compareGroups(s.seen, s.data.follows, s.data.groups);
  if (!rows.length) return empty(t(`To compare, get at least ${GROUP_FROM} followers of an account.`, `Para comparar, trae al menos ${GROUP_FROM} seguidores de una cuenta.`));
  const cell = (r: (typeof rows)[number], id: RateId) => {
    const { ids, of } = r.rates[id];
    if (!of) return h('td', { class: 'muted' }, '–');
    const share = ids.length / of;
    const bar = h('span', { class: 'place-bar' });
    bar.style.width = `${share * 100}%`;
    return h('td', {}, h('button', { class: 'rate', type: 'button', disabled: !ids.length, title: t(`${ids.length} of ${of}. See who they are.`, `${ids.length} de ${of}. Ver quiénes son.`), onclick: () => s.gallery(ids) }, h('b', {}, `${Math.round(share * 100)}%`), h('span', { class: 'place-track' }, bar)));
  };
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'rates' },
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('Followers of', 'Seguidores de')), ...RATES.map((id) => h('th', { scope: 'col' }, traitName(id))))),
        h('tbody', {}, ...rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, h('button', { class: 'link-btn', type: 'button', onclick: () => s.onSelect(r.id) }, r.name), h('span', { class: 'muted small' }, t(`${r.count} followers`, `${r.count} seguidores`))), ...RATES.map((id) => cell(r, id))))),
      ),
    ),
    h('p', { class: 'muted small' }, t('They are the followers you got, not all the ones each account has: a difference is a clue to look closer.', 'Son los seguidores que trajiste, no todos los que tiene cada cuenta: una diferencia es una pista para mirar más.')),
  );
}

/** For each account, its followers in the order they came and when each one was created. */
export function arrivalView(s: Stage): HTMLElement {
  const wanted = s.data.groups.map((g) => ({ ...g, people: arrivals(s.seen, s.data.follows, g.id) })).filter((g) => g.people.length >= GROUP_FROM);
  if (!wanted.length) return empty(t(`To see the order, get at least ${GROUP_FROM} followers of an account.`, `Para ver el orden, trae al menos ${GROUP_FROM} seguidores de una cuenta.`));
  const times = wanted.flatMap((g) => g.people.flatMap((p) => (p.createdAt ? [Date.parse(p.createdAt)] : [])));
  const y0 = new Date(Math.min(...times)).getUTCFullYear();
  const y1 = new Date(Math.max(...times)).getUTCFullYear() + 1;
  const [from, to] = [Date.UTC(y0, 0, 1), Date.UTC(y1, 0, 1)];
  const H = 130;
  const LEFT = 46;
  const longest = Math.max(...wanted.map((g) => g.people.length));
  const step = Math.min(18, (s.width - LEFT - 16) / longest);
  const r = Math.max(2.5, Math.min(5, step * 0.42));
  const py = (at: number) => H - 10 - ((at - from) / (to - from)) * (H - 20);
  const every = Math.max(1, Math.ceil((y1 - y0) / 4));
  return h(
    'div',
    {},
    ...wanted.map((g) => {
      const root = svg('svg', { width: s.width, height: H, class: 'arrival', role: 'group', 'aria-label': g.name });
      for (let y = y0; y <= y1; y += every) root.append(svg('line', { x1: LEFT, x2: s.width - 8, y1: py(Date.UTC(y, 0, 1)), y2: py(Date.UTC(y, 0, 1)) }), svg('text', { x: LEFT - 8, y: py(Date.UTC(y, 0, 1)), dy: '0.33em', 'text-anchor': 'end' }, String(y)));
      g.people.forEach((p, i) => {
        if (!p.createdAt) return;
        const label = `${i + 1}. @${p.username} · ${formatDate(p.createdAt)}`;
        const dot = svg('circle', { class: s.chosen.has(p.id) ? 'on' : '', cx: LEFT + step * (i + 0.5), cy: py(Date.parse(p.createdAt)), r }, svg('title', {}, label));
        dot.dataset.id = p.id;
        dot.addEventListener('click', () => s.onSelect(p.id));
        root.append(dot);
      });
      return h('section', { class: 'arrival-row' }, h('h3', {}, g.name, h('span', { class: 'muted small' }, t(` ${g.people.length} followers`, ` ${g.people.length} seguidores`))), root);
    }),
  );
}
