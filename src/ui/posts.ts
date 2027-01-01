import type { Refusal } from '../data/gate';
import type { Post, Profile, Settings } from '../data/model';
import { parsePostLink } from '../data/project';
import { nodeName, postNodeId, type GraphIndex, type GraphNode } from '../graph/graph';
import { t } from '../i18n';
import { swatch } from './details';
import { errorLine, field, showDialog } from './dialogs';
import { h } from './dom';
import { formatDateTime, formatNumber, formatRelative, formatTime, formatUsd } from './format';
import { priceNote } from './prices';
import { icon } from './icons';

export interface PostHost {
  /** Id of the profile the project started from. */
  head: string | null;
  ask(): { max: number; usd: number; refusal: Refusal | null };
  onSelect(id: string): void;
  /** Back to the map of profiles. */
  onBack(): void;
  settings: Settings;
  onMore(post: Post): void;
  /** Offer what else can be asked about it. */
  onAskMore(post: Post): void;
  onName(id: string, name: string): void;
  onPatterns(id: string): void;
  onDelete(id: string): void;
}

const CHIPS = 60;
const postUrl = (post: Post): string => `https://x.com/${post.author || 'i/web'}/status/${post.id}`;

/** Everything about the post in the middle. */
export function postPanel(node: GraphNode, graph: GraphIndex, host: PostHost): HTMLElement {
  const post = node.post!;
  const people = post.people.flatMap((id) => graph.get(id) ?? []).sort((a, b) => a.username.localeCompare(b.username));
  const head = host.head ? graph.get(host.head) : undefined;
  const follow = head ? people.filter((p) => graph.follows(p.id, head.id)) : [];
  const rest = people.filter((p) => !follow.includes(p));
  const name = h('input', { class: 'input', type: 'text', maxlength: '80', value: post.name, placeholder: t('What was it about?', '¿De qué era?') });
  name.addEventListener('change', () => host.onName(post.id, name.value.trim()));
  const { max, usd, refusal } = host.ask();
  const wait = refusal?.why === 'limit' ? t(`X asked to wait. You can go on at ${formatTime(refusal.until)}.`, `X pidió esperar. Puedes seguir a las ${formatTime(refusal.until)}.`) : refusal?.why === 'busy' ? t('Asking X…', 'Consultando a X…') : refusal?.why === 'pause' ? t('A short pause between requests…', 'Una pausa corta entre consultas…') : '';
  const group = (title: string, list: Profile[]) => {
    if (!list.length) return null;
    const chip = (p: Profile) => h('li', {}, h('button', { class: 'chip', type: 'button', title: p.name, onclick: () => host.onSelect(p.id) }, ...graph.categoriesOf(p.id).map((c) => swatch(c.color)), `@${p.username}`));
    const ul = h('ul', { class: 'chips' }, ...list.slice(0, CHIPS).map(chip));
    const later = list.slice(CHIPS);
    const button: HTMLElement | null = later.length
      ? h('button', { class: 'link-btn small', type: 'button', onclick: () => {
          ul.append(...later.map(chip));
          button!.remove();
        } }, t(`Show ${later.length} more`, `Mostrar ${later.length} más`))
      : null;
    return h('div', {}, h('h4', { class: 'group-label' }, title, h('span', { class: 'group-count' }, list.length)), ul, button);
  };
  return h(
    'div',
    { class: 'details-inner' },
    h('button', { class: 'btn small back-to-map', type: 'button', onclick: () => host.onBack() }, icon('back', 16), t('Back to the map', 'Volver al mapa')),
    h('h2', { class: 'details-title' }, t('Post', 'Tuit'), post.author ? t(` by @${post.author}`, ` de @${post.author}`) : ''),
    field(t('Your name for it', 'Tu nombre para él'), name, t('The app doesn’t read what the post says.', 'La app no lee lo que dice el tuit.')),
    h(
      'div',
      { class: 'details-actions' },
      h('a', { class: 'btn small', href: postUrl(post), target: '_blank', rel: 'noopener noreferrer', title: t('Opens x.com in a new tab. It doesn’t use the API.', 'Abre x.com en una pestaña nueva. No usa la API.') }, icon('external', 16), t('View post', 'Ver tuit')),
      people.length ? h('button', { class: 'btn small', type: 'button', onclick: () => host.onPatterns(post.id) }, t('See them in Patterns', 'Verlos en Patrones')) : null,
      h('button', { class: 'btn small ask-more', type: 'button', onclick: () => host.onAskMore(post) }, icon('plus', 16), t('Ask for more…', 'Consultar más…')),
    ),
    h('dl', { class: 'asked-dates' }, h('div', {}, h('dt', {}, t('Reposts requested', 'Reposts consultados')), h('dd', {}, formatDateTime(post.repostsAt), h('span', { class: 'muted' }, ` · ${formatRelative(new Date(post.repostsAt))}`)))),
    h(
      'section',
      { class: 'details-connections followers-box' },
      h('h3', { class: 'section-label' }, t('Who reposted it', 'Quiénes lo repostearon'), h('span', { class: 'count' }, formatNumber(people.length))),
      ...(post.page.state === 'more'
        ? [
            h('button', { class: 'btn primary wide', type: 'button', disabled: !!wait, onclick: () => host.onMore(post) }, icon('plus', 16), t(`Get ${max} more…`, `Traer ${max} más…`)),
            h('p', { class: 'field-hint', 'aria-live': 'polite' }, wait || t(`About ${formatUsd(usd)} at most. It asks you first.`, `Cerca de ${formatUsd(usd)} como máximo. Te pregunta antes.`)),
            h('p', { class: 'field-hint' }, priceNote(host.settings)),
          ]
        : [h('p', { class: 'muted small' }, t('X has no more people to show for this post.', 'X no tiene más personas para mostrar de este tuit.'))]),
      group(head ? t(`They follow @${head.username} on your map`, `Siguen a @${head.username} en tu mapa`) : '', follow),
      group(follow.length ? t('Others', 'Los demás') : t('People', 'Personas'), rest),
      rest.length && head ? h('p', { class: 'field-hint' }, t(`“Others” may follow @${head.username} too: you only see the followers you got.`, `“Los demás” también podrían seguir a @${head.username}: solo ves los seguidores que trajiste.`)) : null,
    ),
    h('div', { class: 'danger-zone' }, h('button', { class: 'btn danger-ghost small', type: 'button', onclick: () => host.onDelete(post.id) }, icon('trash', 16), t('Remove this post from the project', 'Quitar este tuit del proyecto'))),
  );
}

/** The posts of the project, and a place to paste the link of another one. */
export function postsDialog(o: { /** Already written, to confirm or change. */ link: string; longest: number; note: string | null; posts: Post[]; graph: GraphIndex; max: number; usd: number; settings: Settings; onOpen: (post: Post) => void; onAsk: (target: Pick<Post, 'id' | 'author'>) => void }): void {
  const link = h('input', { class: 'input', type: 'text', placeholder: 'https://x.com/…/status/…', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '300', value: o.link });
  const error = errorLine();
  const dialog = showDialog({
    title: t('Who reposted a post', 'Quiénes repostearon un tuit'),
    form: true,
    body: [
      field(t('Link to the post', 'Enlace del tuit'), link, t('On X: Share → Copy link.', 'En X: Compartir → Copiar enlace.')),
      h('p', { class: 'cost-line' }, t(`Up to ${o.max} people per click · about ${formatUsd(o.usd)} at most. It asks you first.`, `Hasta ${o.max} personas por clic · cerca de ${formatUsd(o.usd)} como máximo. Te pregunta antes.`)),
      priceNote(o.settings),
      o.note ? h('p', { class: 'field-hint' }, o.note) : null,
      h('p', { class: 'field-hint' }, t('Only reposts: X doesn’t share who liked a post with this kind of access.', 'Solo reposts: con este tipo de acceso, X no comparte quién dio like.')),
      o.posts.length
        ? h('div', {}, h('h3', { class: 'section-label' }, t('Already in this project', 'Ya están en este proyecto')), h('ul', { class: 'post-list' }, ...o.posts.map((post) => h('li', {}, h('button', { class: 'link-btn', type: 'button', onclick: () => {
            dialog.close();
            o.onOpen(post);
          } }, nodeName(o.graph.get(postNodeId(post.id)))), h('span', { class: 'muted small' }, t(` ${post.people.length} people · ${formatDateTime(post.repostsAt)}`, ` ${post.people.length} personas · ${formatDateTime(post.repostsAt)}`))))))
        : null,
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Continue', 'Continuar'),
        primary: true,
        onClick: () => {
          error.clear();
          const target = parsePostLink(link.value, o.longest);
          if (!target) return error.show(t('Paste the whole link: x.com/name/status/number.', 'Pega el enlace completo: x.com/nombre/status/número.'), link);
          o.onAsk(target);
        },
      },
    ],
    initialFocus: link,
  });
}
