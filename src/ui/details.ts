import { splitMentions } from '../data/project';
import { pageOf, type Category, type Past, type Profile, type Settings, type Side } from '../data/model';
import { isSeen, type Advice, type Reason } from '../data/advice';
import { leanOf, type ChartId } from '../data/patterns';
import { amplified, totalOf } from '../data/extras';
import { hasDefaultPhoto } from '../data/shared';
import type { Refusal } from '../data/gate';
import { nodeName, type GraphIndex } from '../graph/graph';
import { largerPhoto, leanText, notedText } from '../graph/renderer';
import { t } from '../i18n';
import { h, type Child } from './dom';
import { formatDate, formatDateTime, formatNumber, formatRelative, formatTime, formatUsd } from './format';
import { priceNote } from './prices';
import { icon } from './icons';

export interface DetailsHost {
  photos: boolean;
  /** Id of the project's main profile. */
  head: string | null;
  categories: Category[];
  /** Most profiles one click will bring from one of its lists, and why it can't be asked now. */
  ask(p: Profile, side: Side): { max: number; usd: number; refusal: Refusal | null };
  onSelect(id: string): void;
  /** Whether its posts are on the map now, and to put them there or take them off. */
  postsShown: boolean;
  onPosts(on: boolean): void;
  onPeople(id: string, side: Side): void;
  /** The profile with that username, when it's already in the project. */
  /** Longest username there can be. */
  longest: number;
  find(username: string): Profile | undefined;
  /** Go to an account named in a biography, or offer to add it. */
  onMention(username: string): void;
  settings: Settings;
  onRefresh(id: string): void;
  /** Offer what else can be asked about it. */
  onAskMore(id: string): void;
  /** See it in Patterns, chosen among the rest. */
  onChart(id: string, chart: ChartId): void;
  onNotes(id: string, text: string): void;
  onNotesDone(): void;
  /** Turn a category on or off; null removes them all. */
  onCategory(id: string, category: string | null | 'new'): void;
  onStar(id: string): void;
  /** What the app suggests about it, if anything. */
  advice: Advice | null;
  /** Leave the suggestion as looked at, or not. */
  onSeen(id: string, on: boolean): void;
  onDelete(id: string): void;
  /** Note a connection the person saw. */
  onNote(id: string): void;
  onUnnote(source: string, target: string): void;
}

export function swatch(color: string): HTMLElement {
  const el = h('span', { class: 'swatch', 'aria-hidden': 'true' });
  el.style.setProperty('--swatch', color);
  return el;
}

const CHIPS = 40;

type Page = 'profile' | 'followers' | 'verified' | 'following' | 'replies' | 'media' | 'highlights' | 'articles' | 'about' | 'search';

/** The public pages of a profile on x.com. X can change these addresses: they are all here. */
export function pageUrl(username: string, page: Page): string {
  const name = encodeURIComponent(username);
  const paths: Record<Exclude<Page, 'search'>, string> = { profile: '', followers: '/followers', verified: '/verified_followers', following: '/following', replies: '/with_replies', media: '/media', highlights: '/highlights', articles: '/articles', about: '/about' };
  return page === 'search' ? `https://x.com/search?q=from%3A${name}&f=live` : `https://x.com/${name}${paths[page]}`;
}

/** Opens in the browser, with the person's own session there. Nothing goes through the API. */
export const pageLink = (p: Profile, page: Page, cls: string, ...label: Child[]): HTMLElement =>
  h('a', { class: cls, href: pageUrl(p.username, page), target: '_blank', rel: 'noopener noreferrer', title: t('Opens x.com in a new tab. It doesn’t use the API.', 'Abre x.com en una pestaña nueva. No usa la API.') }, ...label);

function pagesOnX(p: Profile): HTMLElement {
  const pages: [Page, string][] = [
    ['followers', t('Followers', 'Seguidores')],
    ['verified', t('Verified followers', 'Seguidores verificados')],
    ['following', t('Following', 'Seguidos')],
    ['replies', t('Posts and replies', 'Publicaciones y respuestas')],
    ['media', t('Photos and videos', 'Fotos y videos')],
    ['highlights', t('Its highlights on X', 'Lo que destaca en X')],
    ['articles', t('Articles', 'Artículos')],
    ['about', t('About this account', 'Acerca de esta cuenta')],
    ['search', t('Search its posts', 'Buscar sus publicaciones')],
  ];
  return h(
    'section',
    { class: 'pages-on-x' },
    h('h3', { class: 'section-label' }, t('Open on X', 'Abrir en X')),
    h('ul', { class: 'chips' }, ...pages.map(([page, name]) => h('li', {}, pageLink(p, page, 'chip', name, icon('external', 12))))),
    h('p', { class: 'field-hint' }, t('In your browser, at no cost. X may ask you to sign in, and some pages may be empty.', 'En tu navegador, sin costo. X puede pedirte iniciar sesión, y algunas páginas pueden estar vacías.')),
  );
}

/** Everything about the profile in the middle. */
export function detailsFor(p: Profile, graph: GraphIndex, host: DetailsHost): HTMLElement {
  const photo = host.photos && p.photo ? h('img', { class: 'profile-photo', src: largerPhoto(p.photo), alt: '', referrerpolicy: 'no-referrer' }) : null;
  const blank = h('span', { class: 'profile-photo blank', 'aria-hidden': 'true' }, [...p.username][0]?.toUpperCase());
  photo?.addEventListener('error', () => photo.replaceWith(blank));
  const lean = leanOf(p);
  const stat = (n: number | null, label: string, page?: Page) => h('div', { class: 'stat' }, h('dd', {}, formatNumber(n)), h('dt', {}, page ? pageLink(p, page, 'stat-link', label) : label));
  const notes = h('textarea', { class: 'input notes', rows: '4', maxlength: '20000', placeholder: t('What do you notice? Only you write here.', '¿Qué notas? Aquí solo escribes tú.') });
  notes.value = p.notes;
  notes.addEventListener('input', () => host.onNotes(p.id, notes.value));
  notes.addEventListener('blur', () => host.onNotesDone());
  notes.setAttribute('aria-label', t('My notes', 'Mis notas'));

  return h(
    'div',
    { class: 'details-inner' },
    h('div', { class: 'profile-head' }, photo ?? blank, h('div', { class: 'profile-names' }, h('h2', { class: 'details-title' }, p.name), h('p', { class: 'profile-handle' }, `@${p.username}`, p.protected ? h('span', { class: 'private-tag' }, icon('lock', 13), t('Private', 'Privado')) : null))),
    h('div', { class: 'details-category' }, categoryPicker(p, host), h('button', { class: 'star-btn', type: 'button', 'aria-pressed': String(p.starred), title: t('Only you mark this, for yourself', 'Solo lo marcas tú, para ti'), onclick: () => host.onStar(p.id) }, icon('star', 15), p.starred ? t('Highlighted', 'Destacado') : t('Highlight', 'Destacar'))),
    adviceBox(p, graph, host),
    h(
      'div',
      { class: 'details-actions' },
      pageLink(p, 'profile', 'btn small', icon('external', 16), t('View profile', 'Ver perfil')),
      h('button', { class: 'btn small', type: 'button', title: t('Ask X for this profile again (1 profile)', 'Pedirle a X este perfil otra vez (1 perfil)'), onclick: () => host.onRefresh(p.id) }, icon('refresh', 16), t('Update…', 'Actualizar…')),
      h('button', { class: 'btn small ask-more', type: 'button', onclick: () => host.onAskMore(p.id) }, icon('plus', 16), t('Ask for more…', 'Consultar más…')),
    ),
    p.bio.trim() ? h('div', { class: 'details-description' }, ...bioWithLinks(p, host)) : h('p', { class: 'details-description empty' }, t('No biography.', 'Sin biografía.')),
    h('dl', { class: 'stats' }, stat(p.followers, t('Followers', 'Seguidores'), 'followers'), stat(p.following, t('Following', 'Seguidos'), 'following'), stat(p.posts, t('Posts', 'Publicaciones'), 'profile')),
    lean ? h('p', { class: 'details-meta' }, swatch(`var(--lean-${lean})`), ' ', leanText(lean), '. ', h('span', { class: 'muted' }, t('A clue, not a proof.', 'Es una pista, no una prueba.'))) : null,
    p.extra ? h('dl', { class: 'stats' }, stat(p.extra.likes, t('Likes given', 'Likes que ha dado')), stat(p.extra.media, t('Photos and videos', 'Fotos y videos'), 'media'), stat(p.extra.listed, t('Lists it is in', 'Listas en que está'))) : null,
    p.createdAt ? h('p', { class: 'details-meta' }, t(`On X since ${formatDate(p.createdAt)}`, `En X desde el ${formatDate(p.createdAt)}`)) : null,
    h(
      'dl',
      { class: 'asked-dates' },
      askedDate(t('Data updated', 'Datos actualizados'), p.fetchedAt),
      askedDate(t('Followers requested', 'Seguidores consultados'), p.followersAt),
      askedDate(t('Following requested', 'Seguidos consultados'), p.followingAt ?? null),
    ),
    postingSection(p, host),
    moreAbout(p, host.photos),
    pagesOnX(p),
    changes(p),
    peopleSection(p, 'followers', graph, host),
    peopleSection(p, 'following', graph, host),
    // Once, for both lists.
    !p.protected && (['followers', 'following'] as const).some((side) => pageOf(p, side).state !== 'done') ? h('p', { class: 'field-hint' }, priceNote(host.settings)) : null,
    h('section', { class: 'details-connections' }, h('h3', { class: 'section-label' }, t('My notes', 'Mis notas')), notes),
    wayToHead(p, graph, host),
    postsSection(p, graph, host),
    connections(p, graph, host),
    h('div', { class: 'danger-zone' }, h('button', { class: 'btn danger-ghost small', type: 'button', onclick: () => host.onDelete(p.id) }, icon('trash', 16), t('Delete this profile’s data…', 'Eliminar los datos de este perfil…'))),
  );
}

/** What was asked about its tweets and lists, in short: the rest is in Patterns. */
function postingSection(p: Profile, host: DetailsHost): HTMLElement | null {
  const { activity, tweets, lists } = p;
  if (!activity && !tweets && !lists) return null;
  const see = (chart: ChartId, text: string) => h('button', { class: 'link-btn small', type: 'button', onclick: () => host.onChart(p.id, chart) }, text);
  const kinds = (kind: string) => tweets?.filter((x) => x.kind === kind).length ?? 0;
  const row = (title: string, at: string, text: string, ...more: Child[]) => h('div', { class: 'posting-row' }, h('p', {}, h('strong', {}, title), ' ', text, h('span', { class: 'muted' }, ` · ${formatRelative(new Date(at))}`)), ...more);
  return h(
    'section',
    { class: 'details-connections' },
    h('h3', { class: 'section-label' }, t('What it posts', 'Lo que publica')),
    activity ? row(t('Per hour:', 'Por hora:'), activity.at, t(`${formatNumber(totalOf(activity))} tweets in ${Math.max(1, Math.round(activity.hours.length / 24))} days`, `${formatNumber(totalOf(activity))} tuits en ${Math.max(1, Math.round(activity.hours.length / 24))} días`), see('week', t('See the week', 'Ver la semana'))) : null,
    tweets
      ? row(t('Latest tweets:', 'Últimos tuits:'), p.tweetsAt!, t(`${kinds('repost')} reposts, ${kinds('reply')} answers, ${kinds('quote')} quotes and ${kinds('post')} of its own`, `${kinds('repost')} reposts, ${kinds('reply')} respuestas, ${kinds('quote')} citas y ${kinds('post')} propios`),
          h('ul', { class: 'chips' }, ...amplified([p]).slice(0, 5).map((x) => h('li', {}, h('button', { class: 'chip', type: 'button', onclick: () => host.onMention(x.name) }, `@${x.name}`, h('span', { class: 'muted' }, x.tweets))))),
          see('amplified', t('See who it amplifies', 'Ver a quién amplifica')))
      : null,
    lists ? row(t('Lists:', 'Listas:'), p.listsAt!, lists.length ? lists.slice(0, 3).map((x) => x.name).join(', ') + (lists.length > 3 ? t(` and ${lists.length - 3} more`, ` y ${lists.length - 3} más`) : '') : t('none', 'ninguna'), lists.length ? see('lists', t('See lists in common', 'Ver listas en común')) : null) : null,
  );
}

export function reasonText(r: Reason): string {
  const others = (n: number, one: string, many: string) => (n === 1 ? one : many);
  switch (r.kind) {
    case 'joins':
      return t(`It connects ${r.names.length} of your profiles: ${r.names.slice(0, 4).join(', ')}.`, `Conecta ${r.names.length} de tus perfiles: ${r.names.slice(0, 4).join(', ')}.`);
    case 'link':
      return t(`Same link as ${r.ids.length} ${others(r.ids.length, 'other', 'others')} on your map.`, `Mismo enlace que ${r.ids.length} más de tu mapa.`);
    case 'bio':
      return t(`Same biography as ${r.ids.length} ${others(r.ids.length, 'other', 'others')} on your map.`, `Misma biografía que ${r.ids.length} más de tu mapa.`);
    case 'name':
      return t(`Same name as ${r.ids.length} ${others(r.ids.length, 'other', 'others')} on your map.`, `Mismo nombre que ${r.ids.length} más de tu mapa.`);
    case 'day':
      return t(`Created the same day as ${r.ids.length} others on your map.`, `Creada el mismo día que otras ${r.ids.length} de tu mapa.`);
    case 'rhythm':
      return t(`It posts a lot: about ${formatNumber(Math.round(r.perDay))} a day.`, `Publica muchísimo: cerca de ${formatNumber(Math.round(r.perDay))} al día.`);
    case 'renamed':
      return t(`It changed its username: it was @${r.from}.`, `Cambió de usuario: antes era @${r.from}.`);
    case 'private':
      return t('It’s private: X doesn’t share its followers.', 'Es privada: X no comparte sus seguidores.');
    case 'follows-many':
      return t('It follows many accounts and almost nobody follows it.', 'Sigue a muchas cuentas y casi nadie la sigue.');
    case 'few-followers':
      return t('It has very few followers to look at.', 'Tiene muy pocos seguidores para mirar.');
    case 'huge':
      return t('It has so many followers that getting a few would tell little.', 'Tiene tantos seguidores que traer unos pocos diría casi nada.');
    case 'silent':
      return t('It has no posts.', 'No tiene publicaciones.');
  }
}

/** How many of a list are in sight before asking for the rest. */
const WHO_FIRST = 6;

/** A reason, and who the others in it are: each one opens on the map. */
export function reasonItem(r: Reason, graph: GraphIndex, onSelect: (id: string) => void): HTMLElement {
  const people = 'ids' in r ? r.ids.filter((id) => graph.has(id)) : [];
  if (!people.length) return h('li', {}, reasonText(r));
  const chips = (ids: string[]) =>
    ids.map((id) => {
      const p = graph.get(id)!;
      return h('li', {}, h('button', { class: 'chip', type: 'button', title: p.name, onclick: () => onSelect(id) }, p.starred ? '★ ' : '', nodeName(p)));
    });
  const list = h('ul', { class: 'chips who' }, ...chips(people.slice(0, WHO_FIRST)));
  const rest = people.slice(WHO_FIRST);
  const more = h('button', { class: 'link-btn small', type: 'button', onclick: () => {
    const first = list.children.length;
    more.parentElement!.remove();
    list.append(...chips(rest));
    list.children[first - 1].querySelector('button')?.focus();
  } }, t(`See ${rest.length} more`, `Ver ${rest.length} más`));
  if (rest.length) list.append(h('li', {}, more));
  // The list already names them.
  return h('li', {}, r.kind === 'joins' ? t(`It connects ${people.length} of your profiles:`, `Conecta ${people.length} de tus perfiles:`) : reasonText(r), list);
}

/** A suggestion about where to look and spend, always with its reasons. */
function adviceBox(p: Profile, graph: GraphIndex, host: DetailsHost): HTMLElement | null {
  const a = host.advice;
  if (!a) return null;
  const list = (reasons: Reason[]) => h('ul', {}, ...reasons.map((r) => reasonItem(r, graph, host.onSelect)));
  const box = (kind: string, title: string, ...children: Child[]) => h('section', { class: `advice ${kind}` }, h('h3', {}, title), ...children);
  const note = h('p', { class: 'field-hint' }, t('Only about where to look and spend. It doesn’t say who the account is.', 'Solo es sobre dónde mirar y gastar. No dice quién es la cuenta.'));
  if (a.suggest === 'highlight') {
    const seen = isSeen(p, a);
    const button = p.starred
      ? null
      : h('button', { class: 'btn small seen-btn', type: 'button', title: seen ? undefined : t('It stops glowing on the map. It will again if there is a new reason.', 'Deja de brillar en el mapa. Volverá a hacerlo si aparece una razón nueva.'), onclick: () => host.onSeen(p.id, !seen) }, icon(seen ? 'undo' : 'check', 15), seen ? t('Call attention again', 'Volver a señalarlo') : t('Already seen', 'Ya lo vi'));
    return box(seen && !p.starred ? 'none' : 'look', p.starred ? t('Highlighted: worth looking at', 'Destacado: vale la pena mirarlo') : seen ? t('You already looked at it', 'Ya lo viste') : t('Suggestion: highlight it', 'Sugerencia: destacarlo'), list(a.look), a.skip.length ? h('div', {}, h('p', { class: 'advice-but' }, t('But think twice before paying for its followers:', 'Pero piénsalo antes de pagar por sus seguidores:')), list(a.skip)) : null, note, button);
  }
  if (a.suggest === 'skip')
    return p.starred
      ? box('none', t('You highlighted it. Before paying for its followers:', 'Tú lo destacaste. Antes de pagar por sus seguidores:'), list(a.skip), note)
      : box('skip', t('Suggestion: ignore it for now', 'Sugerencia: ignorarlo por ahora'), list(a.skip), note);
  return p.starred ? null : box('none', t('No suggestion', 'Sin sugerencia'), h('p', { class: 'field-hint' }, t('Nothing stands out with what you have so far.', 'Con lo que tienes hasta ahora, nada llama la atención.')));
}

/** The rest of what X said. Links are only text: opening an unknown one is the person's decision. */
/** The biography, where each account it names leads to it: free when it's already here, asking first when it isn't. Hashtags open on X. */
function bioWithLinks(p: Profile, host: DetailsHost): Child[] {
  return splitMentions(p.bio.trim(), host.longest).map(({ text, username, tag }) => {
    if (tag) return h('a', { class: 'mention', href: `https://x.com/hashtag/${encodeURIComponent(tag)}`, target: '_blank', rel: 'noopener noreferrer', title: t('Opens this hashtag on x.com in a new tab. It doesn’t use the API.', 'Abre este hashtag en x.com, en una pestaña nueva. No usa la API.') }, text);
    if (!username || username.toLowerCase() === p.username.toLowerCase()) return text;
    const had = !!host.find(username);
    return h('button', { class: `mention${had ? '' : ' new'}`, type: 'button', title: had ? t('Already in your project: go to it, at no cost', 'Ya está en tu proyecto: ir a él, sin costo') : t('Not in your project yet. Add it: it tells you the cost and asks first', 'Aún no está en tu proyecto. Agregarlo: te dice el costo y pregunta antes'), onclick: () => host.onMention(username) }, text);
  });
}

function moreAbout(p: Profile, photos: boolean): HTMLElement {
  const x = p.extra;
  if (!x) return h('p', { class: 'field-hint' }, t('This profile came before the app kept likes, location, link and verification. They will come for the same price the next time you get or update it.', 'Este perfil llegó antes de que la app guardara likes, ubicación, enlace y verificación. Vendrán por el mismo precio la próxima vez que lo traigas o lo actualices.'));
  const marks: Record<string, string> = { blue: t('Yes, with paid subscription', 'Sí, con suscripción de pago'), business: t('Yes, organization', 'Sí, organización'), government: t('Yes, government', 'Sí, gobierno') };
  const row = (label: string, value: string | false) => (value ? h('div', {}, h('dt', {}, label), h('dd', {}, value)) : null);
  const banner = photos && x.banner ? h('img', { class: 'profile-banner', src: `${x.banner}/600x200`, alt: '', referrerpolicy: 'no-referrer' }) : null;
  banner?.addEventListener('error', () => banner.remove());
  return h(
    'div',
    {},
    h(
      'dl',
      { class: 'more-about' },
      row(t('Location', 'Ubicación'), x.location),
      row(t('Link', 'Enlace'), x.link.replace(/^https?:\/\//, '')),
      row(t('Check mark', 'Verificada'), x.verified ? (marks[x.verified] ?? t('Yes', 'Sí')) : t('No', 'No')),
      row(t('Identity', 'Identidad'), x.identity && t('Verified by X', 'Comprobada por X')),
      row(t('Parody', 'Parodia'), x.parody && t('It says so itself', 'Ella misma lo indica')),
      row(t('Verified followers', 'Seguidores verificados'), x.verifiedFollowers !== null && formatNumber(x.verifiedFollowers)),
      row(t('Photo', 'Foto'), hasDefaultPhoto(p) && t('X’s default one', 'La que X pone por defecto')),
      row(t('Header picture', 'Portada'), !x.banner && t('None', 'No tiene')),
    ),
    banner,
  );
}

/** What changed between the dates its data came, from what was already paid for. */
function changes(p: Profile): HTMLElement | null {
  if (!p.past?.length) return null;
  const all: Past[] = [...p.past, { at: p.fetchedAt, username: p.username, name: p.name, followers: p.followers, following: p.following, posts: p.posts, likes: p.extra?.likes ?? null }];
  const steps = all.slice(1).map((now, i) => {
    const was = all[i];
    const diff = (a: number | null, b: number | null, name: string) => (a === null || b === null || a === b ? '' : `${b > a ? '+' : '−'}${formatNumber(Math.abs(b - a))} ${name}`);
    const parts = [
      was.username !== now.username && t(`was @${was.username}`, `antes era @${was.username}`),
      was.name !== now.name && t(`was named “${was.name}”`, `antes se llamaba “${was.name}”`),
      diff(was.followers, now.followers, t('followers', 'seguidores')),
      diff(was.following, now.following, t('following', 'seguidos')),
      diff(was.posts, now.posts, t('posts', 'publicaciones')),
      diff(was.likes, now.likes, t('likes given', 'likes dados')),
    ].filter(Boolean);
    return h('li', {}, h('span', { class: 'muted small' }, t(`${formatDateTime(was.at)} to ${formatDateTime(now.at)}`, `Del ${formatDateTime(was.at)} al ${formatDateTime(now.at)}`)), h('span', {}, parts.join(' · ') || t('Nothing changed.', 'No cambió nada.')));
  });
  return h('section', { class: 'details-connections' }, h('h3', { class: 'section-label' }, t('What changed', 'Qué cambió')), h('ul', { class: 'change-list' }, ...steps.reverse().slice(0, 8)));
}

function askedDate(label: string, iso: string | null): HTMLElement {
  return h('div', {}, h('dt', {}, label), iso ? h('dd', {}, formatDateTime(iso), h('span', { class: 'muted' }, ` · ${formatRelative(new Date(iso))}`)) : h('dd', { class: 'muted' }, t('Never', 'Nunca')));
}

/** How this profile is joined to the main one, with what is already on the map. */
function wayToHead(p: Profile, graph: GraphIndex, host: DetailsHost): HTMLElement | null {
  const head = host.head ? graph.get(host.head) : undefined;
  if (!head || head.id === p.id) return null;
  const way = graph.path(p.id, head.id);
  const section = (...children: Child[]) => h('section', { class: 'details-connections way' }, h('h3', { class: 'section-label' }, t(`Way to @${head.username}`, `Camino hasta @${head.username}`)), ...children);
  if (!way) return section(h('p', { class: 'muted small' }, t('Not joined yet. It will be when someone among the followers you get, on either side, is also on the other, or if you note a connection yourself.', 'Todavía no se conectan. Pasará cuando, entre los seguidores que traigas de un lado, haya alguien que también esté en el otro, o si anotas tú una conexión.')));
  const items: Child[] = [];
  way.forEach((id, i) => {
    if (i) {
      const [a, b] = [graph.follows(way[i - 1], id), graph.follows(id, way[i - 1])];
      const [sign, words] = a && b ? ['↔', t('follow each other', 'se siguen mutuamente')] : a ? ['→', t('follows', 'sigue a')] : b ? ['←', t('is followed by', 'es seguido por')] : ['–', t('joined by a post', 'unidos por un tuit')];
      const noted = graph.notedBetween(way[i - 1], id);
      items.push(h('li', { class: 'way-step' }, h('span', { 'aria-hidden': 'true' }, `${sign} `), words, noted ? ` (${notedText(noted)})` : ''));
    }
    items.push(h('li', {}, id === p.id ? h('b', {}, nodeName(graph.get(id))) : h('button', { class: 'chip', type: 'button', onclick: () => host.onSelect(id) }, nodeName(graph.get(id)))));
  });
  return section(h('ul', { class: 'chips' }, ...items), h('p', { class: 'field-hint' }, t('The arrow points to who is followed. It’s the shortest way with what you have; there may be others.', 'La flecha apunta a quien es seguido. Es el camino más corto con lo que tienes; puede haber otros.')));
}

/** The posts it wrote or reposted, out of those the person asked about. They come to the map only when asked. */
function postsSection(p: Profile, graph: GraphIndex, host: DetailsHost): HTMLElement | null {
  const all = graph.postsOf(p.id);
  if (!all.length) return null;
  const reposted = new Set(graph.repostedBy(p.id));
  const group = (title: string, list: typeof all) =>
    list.length ? h('div', {}, h('h4', { class: 'group-label' }, title, h('span', { class: 'group-count' }, list.length)), h('ul', { class: 'chips' }, ...list.map((n) => h('li', {}, h('button', { class: 'chip', type: 'button', title: t('See who reposted it', 'Ver quiénes lo repostearon'), onclick: () => host.onSelect(n.id) }, nodeName(n)))))) : null;
  return h(
    'section',
    { class: 'details-connections' },
    h('h3', { class: 'section-label' }, 'Reposts', h('span', { class: 'count' }, all.length)),
    group(t('Reposted', 'Reposteó'), all.filter((n) => reposted.has(n))),
    group(t('Its own posts', 'Sus tuits'), all.filter((n) => !reposted.has(n))),
    h('button', { class: 'btn small posts-toggle', type: 'button', 'aria-pressed': String(host.postsShown), onclick: () => host.onPosts(!host.postsShown) }, icon('repost', 15), host.postsShown ? t('Take off the map', 'Quitar del mapa') : t('Show on the map', 'Mostrar en el mapa')),
  );
}

/** Its followers or who it follows, a few per click: two lists that X gives and charges apart. */
function peopleSection(p: Profile, side: Side, graph: GraphIndex, host: DetailsHost): HTMLElement {
  const followers = side === 'followers';
  const page = pageOf(p, side);
  const total = p[side];
  const have = [...graph.neighbors(p.id)].filter((id) => (followers ? graph.follows(id, p.id) : graph.follows(p.id, id))).length;
  const section = (...children: Child[]) =>
    h('section', { class: `details-connections people-box ${side}-box` }, h('h3', { class: 'section-label' }, swatch(`var(--side-${side})`), followers ? t('Get followers', 'Traer seguidores') : t('Get who it follows', 'Traer seguidos')), ...children);
  const none = (text: string) => section(h('p', { class: 'muted small' }, text));
  if (p.protected) return none(followers ? t('This profile is private: X doesn’t share its followers.', 'Este perfil es privado: X no comparte sus seguidores.') : t('This profile is private: X doesn’t share who it follows.', 'Este perfil es privado: X no comparte a quién sigue.'));
  if (page.state === 'done') return none(followers ? t('X has no more followers to show for this profile.', 'X no tiene más seguidores para mostrar de este perfil.') : t('X has nobody else to show that this profile follows.', 'X no tiene más seguidos para mostrar de este perfil.'));
  if (page.state === 'none' && total === 0) return none(followers ? t('This profile has no followers.', 'Este perfil no tiene seguidores.') : t('This profile follows nobody.', 'Este perfil no sigue a nadie.'));
  const { max, usd, refusal } = host.ask(p, side);
  const more = page.state === 'more';
  const wait = refusal?.why === 'limit' ? t(`X asked to wait. You can go on at ${formatTime(refusal.until)}.`, `X pidió esperar. Puedes seguir a las ${formatTime(refusal.until)}.`) : refusal?.why === 'busy' ? t('Asking X…', 'Consultando a X…') : refusal?.why === 'pause' ? t('A short pause between requests…', 'Una pausa corta entre consultas…') : '';
  const first = followers
    ? t(`Get ${max} ${max === 1 ? 'follower' : 'followers'}…`, `Traer ${max} ${max === 1 ? 'seguidor' : 'seguidores'}…`)
    : t(`Get ${max} it follows…`, `Traer ${max} ${max === 1 ? 'seguido' : 'seguidos'}…`);
  return section(
    h(
      'button',
      { class: `btn wide${followers ? ' primary' : ''}`, type: 'button', disabled: !!wait, onclick: () => host.onPeople(p.id, side) },
      icon(more ? 'plus' : 'users', 16),
      more ? (followers ? t(`Get ${max} more…`, `Traer ${max} más…`) : t(`Get ${max} more it follows…`, `Traer ${max} seguidos más…`)) : first,
    ),
    h('p', { class: 'field-hint', 'aria-live': 'polite' }, wait || t(`About ${formatUsd(usd)} at most. It asks you first.`, `Cerca de ${formatUsd(usd)} como máximo. Te pregunta antes.`)),
    have && total ? h('p', { class: 'field-hint' }, t(`You have ${formatNumber(have)} of ${formatNumber(total)}`, `Tienes ${formatNumber(have)} de ${formatNumber(total)}`)) : null,
  );
}

function connections(p: Profile, graph: GraphIndex, host: DetailsHost): HTMLElement {
  const all = [...graph.neighbors(p.id)].map((id) => graph.get(id)!).sort((a, b) => a.username.localeCompare(b.username));
  const noted = all.flatMap((q) => [[p, q], [q, p]].filter(([a, b]) => graph.isNoted(a.id, b.id)));
  const group = (side: Side, title: string, list: Profile[], other: (q: Profile) => boolean) => {
    if (!list.length) return null;
    const chip = (q: Profile) => {
      const colors = graph.categoriesOf(q.id).map((c) => c.color);
      const mutual = other(q);
      return h('li', {}, h('button', { class: 'chip', type: 'button', title: [q.name, mutual ? t('they follow each other', 'se siguen mutuamente') : '', q.followersAt ? t(`followers requested on ${formatDateTime(q.followersAt)}`, `seguidores consultados el ${formatDateTime(q.followersAt)}`) : ''].filter(Boolean).join(' · '), onclick: () => host.onSelect(q.id) }, ...colors.map(swatch), `@${q.username}`, mutual ? icon('swap', 13) : null));
    };
    const ul = h('ul', { class: 'chips' }, ...list.slice(0, CHIPS).map(chip));
    const rest = list.slice(CHIPS);
    const button: HTMLElement | null = rest.length
      ? h('button', { class: 'link-btn small', type: 'button', onclick: () => {
          ul.append(...rest.map(chip));
          button!.remove();
        } }, t(`Show ${rest.length} more`, `Mostrar ${rest.length} más`))
      : null;
    return h('div', {}, h('h4', { class: 'group-label' }, swatch(`var(--side-${side})`), title, h('span', { class: 'group-count' }, list.length)), ul, button);
  };
  const followers = all.filter((q) => graph.follows(q.id, p.id));
  const following = all.filter((q) => graph.follows(p.id, q.id));
  return h(
    'section',
    { class: 'details-connections' },
    h('h3', { class: 'section-label' }, t('Connections on the map', 'Conexiones en el mapa'), h('span', { class: 'count' }, all.length)),
    all.length ? null : h('p', { class: 'muted small' }, t('None yet.', 'Ninguna todavía.')),
    group('following', t('Follows', 'Sigue a'), following, (q) => graph.follows(q.id, p.id)),
    group('followers', t('Followed by', 'Lo siguen'), followers, (q) => graph.follows(p.id, q.id)),
    noted.length
      ? h('div', {}, h('h4', { class: 'group-label' }, t('Noted by you', 'Anotadas por ti'), h('span', { class: 'group-count' }, noted.length)), h('ul', { class: 'noted-list' }, ...noted.map(([a, b]) => {
          const text = t(`@${a.username} follows @${b.username}`, `@${a.username} sigue a @${b.username}`);
          return h('li', {}, h('span', {}, text), h('button', { class: 'link-btn small', type: 'button', 'aria-label': t(`Remove: ${text}`, `Quitar: ${text}`), onclick: () => host.onUnnote(a.id, b.id) }, t('Remove', 'Quitar')));
        })))
      : null,
    h('button', { class: 'btn small note-link', type: 'button', title: t('For one you saw yourself. It asks X for nothing.', 'Para una que viste tú. No le pide nada a X.'), onclick: () => host.onNote(p.id) }, icon('plus', 16), t('Note a connection…', 'Anotar una conexión…')),
  );
}

/** After a choice the panel is drawn again: the menu opens where it was, to choose more. */
let reopen: { id: string; at: number } | null = null;

/** Its categories, and a button with a menu to turn each one on or off. */
function categoryPicker(p: Profile, host: DetailsHost): HTMLElement {
  const own = host.categories.filter((c) => p.categories.includes(c.id));
  const label = own.length ? t('Change categories', 'Cambiar categorías') : t('Choose categories', 'Elegir categorías');
  const button = h('button', { class: 'category-badge category-pick empty', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: label, 'aria-label': label }, own.length ? icon('edit', 13) : label, icon('expandMore', 14));
  const wrap = h('span', { class: 'category-pick-wrap' }, ...own.map((c) => h('span', { class: 'category-badge' }, swatch(c.color), c.name)), button);
  let menu: HTMLElement | null = null;
  const onOutside = (e: PointerEvent) => {
    if (!wrap.contains(e.target as Node)) close(false);
  };
  const close = (refocus: boolean) => {
    menu?.remove();
    menu = null;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    if (refocus) button.focus();
  };
  const item = (value: string | null | 'new', label: Child[], checked: boolean | null) => {
    const el: HTMLElement = h('button', { class: 'category-menu-item', type: 'button', role: checked === null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': checked === null ? undefined : String(checked), tabindex: '-1', onclick: () => {
      const at = [...menu!.querySelectorAll('.category-menu-item')].indexOf(el);
      close(true);
      if (value !== 'new') reopen = { id: p.id, at };
      host.onCategory(p.id, value);
    } }, ...label, checked ? icon('check', 14) : null);
    return el;
  };
  const open = (at = 0) => {
    menu = h(
      'div',
      { class: 'category-menu', role: 'menu' },
      ...host.categories.map((c) => item(c.id, [swatch(c.color), h('span', {}, c.name)], p.categories.includes(c.id))),
      own.length > 1 && item(null, [h('span', { class: 'swatch none', 'aria-hidden': 'true' }), h('span', {}, t('Remove all', 'Quitar todas'))], null),
      h('div', { class: 'category-menu-sep', role: 'separator' }),
      item('new', [icon('plus', 14), h('span', {}, t('New category…', 'Categoría nueva…'))], null),
    );
    menu.addEventListener('keydown', (e) => {
      const items = [...menu!.querySelectorAll<HTMLElement>('.category-menu-item')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown') items[(at + 1) % items.length].focus();
      else if (e.key === 'ArrowUp') items[(at - 1 + items.length) % items.length].focus();
      else if (e.key === 'Escape') close(true);
      else {
        if (e.key === 'Tab') close(false);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    });
    wrap.append(menu);
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    menu.querySelectorAll<HTMLElement>('.category-menu-item')[at]?.focus();
  };
  button.addEventListener('click', () => (menu ? close(true) : open()));
  if (reopen?.id === p.id) {
    const { at } = reopen;
    queueMicrotask(() => wrap.isConnected && open(at));
  }
  reopen = null;
  return wrap;
}
