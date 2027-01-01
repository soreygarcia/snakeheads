import { amplified, bursts, hoursOfDay, listsTogether, peakOf, peopleOf, repeated, totalOf, type Moment } from '../data/extras';
import type { HourCounts, Profile, Topic, TweetKind } from '../data/model';
import { pile } from '../data/patterns';
import { getLang, t } from '../i18n';
import { h, type Child } from './dom';
import { formatDateTime, formatNumber } from './format';
import { icon } from './icons';
import type { Stage } from './people';
import { svg } from './svg';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Room for the usernames. */
const labelOf = (s: Stage) => (s.width > 620 ? 190 : 130);

const empty = (...text: Child[]) => h('div', { class: 'patterns-empty muted' }, ...text);
const missing = (what: string) => empty(h('p', {}, what), h('p', {}, t('Open a profile and press “Ask for more…”.', 'Abre un perfil y pulsa “Consultar más…”.')));
const dayText = (ms: number) => new Intl.DateTimeFormat(getLang(), { weekday: 'short', day: 'numeric' }).format(ms);
const tweetsText = (n: number) => (n === 1 ? t('1 tweet', '1 tuit') : t(`${formatNumber(n)} tweets`, `${formatNumber(n)} tuits`));
const peopleText = (n: number) => (n === 1 ? t('1 profile', '1 perfil') : t(`${formatNumber(n)} profiles`, `${formatNumber(n)} perfiles`));

/** One row per profile, darker where it tweeted more. Each row has its own scale: what matters is when. */
function heat(s: Stage, rows: { p: Profile; cells: (number | null)[]; total: number }[], columns: number, ticks: { at: number; label: string }[], name: (i: number) => string): HTMLElement {
  const width = Math.max(300, s.width - 20);
  const label = labelOf(s);
  const cell = Math.max(0.5, (width - label - 76) / columns);
  const row = (r: (typeof rows)[number]) => {
    const most = Math.max(1, ...r.cells.map((n) => n ?? 0));
    const marks = r.cells.flatMap((n, i) => {
      if (n === 0) return [];
      const rect = svg('rect', { x: i * cell, y: 1, width: Math.max(1, cell - (cell > 4 ? 1 : 0)), height: 18, class: n === null ? 'heat-none' : 'heat-cell', ...(n === null ? {} : { opacity: 0.25 + (0.75 * n) / most }) });
      rect.append(svg('title', {}, `${name(i)}: ${n === null ? t('not asked for', 'sin consultar') : tweetsText(n)}`));
      return [rect];
    });
    return h(
      'li',
      { class: 'heat-row', 'data-id': r.p.id },
      h('button', { class: 'link-btn', type: 'button', title: t('See on the map', 'Ver en el mapa'), onclick: () => s.onSelect(r.p.id) }, `@${r.p.username}`),
      svg('svg', { width: cell * columns, height: 20, role: 'img', 'aria-label': tweetsText(r.total) }, svg('rect', { width: cell * columns, height: 18, y: 1, class: 'heat-back' }), ...marks),
      h('b', {}, formatNumber(r.total)),
    );
  };
  // Only the labels that fit.
  let free = -Infinity;
  const shown = ticks.filter((k) => {
    if (k.at * cell < free) return false;
    free = k.at * cell + 48;
    return true;
  });
  const box = h(
    'div',
    { class: 'heat' },
    h('div', { class: 'heat-axis', 'aria-hidden': 'true' }, ...shown.map((k) => {
      const el = h('span', {}, k.label);
      el.style.left = `${label + k.at * cell}px`;
      return el;
    })),
    h('ul', {}, ...rows.map(row)),
    h('p', { class: 'muted small' }, t('Stronger: more tweets in that hour, compared with the rest of the same row. At the end, the total. Hours of this computer.', 'Más intenso: más tuits en esa hora, comparada con el resto de la misma fila. Al final, el total. Horas de este computador.')),
  );
  box.style.setProperty('--label', `${label - 8}px`);
  return box;
}

/** The last days, hour by hour, all on the same dates: those that tweet together line up. */
export function weekView(s: Stage): HTMLElement {
  const some = s.seen.filter((p) => p.activity?.hours.length);
  if (!some.length) return missing(t('You haven’t asked for anyone’s tweets per hour yet.', 'Aún no has consultado los tuits por hora de nadie.'));
  const ends = some.map((p) => Date.parse(p.activity!.start) + p.activity!.hours.length * HOUR);
  const to = Math.max(...ends);
  const from = Math.max(to - 14 * DAY, Math.min(...some.map((p) => Date.parse(p.activity!.start))));
  const columns = Math.round((to - from) / HOUR);
  const rows = some
    .map((p) => {
      const first = Math.round((Date.parse(p.activity!.start) - from) / HOUR);
      const cells = Array.from({ length: columns }, (_, i) => p.activity!.hours[i - first] ?? null);
      return { p, cells, total: cells.reduce<number>((n, x) => n + (x ?? 0), 0) };
    })
    .sort((a, b) => b.total - a.total);
  const ticks: { at: number; label: string }[] = [];
  for (let i = 0; i < columns; i++) if (new Date(from + i * HOUR).getHours() === 0) ticks.push({ at: i, label: dayText(from + i * HOUR) });
  return heat(s, rows, columns, ticks, (i) => formatDateTime(new Date(from + i * HOUR).toISOString()));
}

/** At what hours of the day each one tweets. */
export function clockView(s: Stage): HTMLElement {
  const rows = s.seen.flatMap((p) => {
    const day = hoursOfDay(p);
    return day?.total ? [{ p, cells: day.hours, total: day.total }] : [];
  });
  if (!rows.length) return missing(t('You haven’t asked for anyone’s tweets yet.', 'Aún no has consultado los tuits de nadie.'));
  // Those with the same busiest hour, together.
  const top = (x: (typeof rows)[number]) => x.cells.indexOf(Math.max(...x.cells));
  rows.sort((a, b) => top(a) - top(b) || b.total - a.total);
  return heat(s, rows, 24, [0, 6, 12, 18].map((at) => ({ at, label: `${at}:00` })), (i) => `${i}:00`);
}

const toggle = <T extends string>(now: T, all: [T, string][], set: (x: T) => void, label: string) =>
  h('div', { class: 'segmented', role: 'group', 'aria-label': label }, ...all.map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(id === now), onclick: () => set(id) }, name)));

/** The accounts they make bigger, most shared first. */
export function amplifiedView(s: Stage, kind: TweetKind | 'all', set: (k: TweetKind | 'all') => void): HTMLElement {
  if (!s.seen.some((p) => p.tweets)) return missing(t('You haven’t asked for anyone’s latest tweets yet.', 'Aún no has consultado los últimos tuits de nadie.'));
  const rows = amplified(s.seen, kind === 'all' ? null : kind);
  const most = Math.max(1, ...rows.map((x) => x.ids.length));
  return h(
    'div',
    { class: 'shared-list' },
    h('div', { class: 'place-tools' }, toggle<TweetKind | 'all'>(kind, [['all', t('All', 'Todo')], ['repost', 'Reposts'], ['reply', t('Answers', 'Respuestas')], ['quote', t('Quotes', 'Citas')]], set, t('What to count', 'Qué contar')), h('p', { class: 'muted small' }, t('Each bar: how many of these profiles do it.', 'Cada barra: cuántos de estos perfiles lo hacen.'))),
    rows.length
      ? h('ul', { class: 'places with-more' }, ...rows.slice(0, 150).map((x) => {
          const li = s.barRow(`@${x.name}`, x.ids, most);
          li.append(h('span', { class: 'muted small' }, tweetsText(x.tweets)), h('button', { class: 'link-btn small', type: 'button', onclick: () => s.onMention(x.name) }, s.knows(x.name) ? t('See it', 'Verla') : t('Add…', 'Agregar…')));
          return li;
        }))
      : h('p', { class: 'muted' }, t('None.', 'Ninguna.')),
  );
}

export function repeatedView(s: Stage, what: 'tags' | 'links', set: (k: 'tags' | 'links') => void): HTMLElement {
  if (!s.seen.some((p) => p.tweets)) return missing(t('You haven’t asked for anyone’s latest tweets yet.', 'Aún no has consultado los últimos tuits de nadie.'));
  const rows = repeated(s.seen, what);
  const most = Math.max(1, ...rows.map((x) => x.ids.length));
  return h(
    'div',
    { class: 'shared-list' },
    h('div', { class: 'place-tools' }, toggle(what, [['tags', 'Hashtags'], ['links', t('Links', 'Enlaces')]], set, t('What to count', 'Qué contar')), h('p', { class: 'muted small' }, t('Used more than once. Each bar: how many profiles use it.', 'Usados más de una vez. Cada barra: cuántos perfiles lo usan.'))),
    rows.length
      ? h('ul', { class: 'places with-more' }, ...rows.slice(0, 150).map((x) => {
          const name = what === 'tags' ? `#${x.name}` : x.name;
          const li = s.barRow(name, x.ids, most);
          li.append(h('span', { class: 'muted small' }, tweetsText(x.tweets)), h('button', { class: 'link-btn small', type: 'button', onclick: () => s.onWords(name) }, t('Who else?…', '¿Quién más?…')));
          return li;
        }))
      : h('p', { class: 'muted' }, t('Nothing is repeated.', 'No se repite nada.')),
  );
}

/** Lists by how many of these profiles are in each. */
export function listsView(s: Stage): HTMLElement {
  const rows = listsTogether(s.seen);
  if (!s.seen.some((p) => p.lists)) return missing(t('You haven’t asked for anyone’s lists yet.', 'Aún no has consultado las listas de nadie.'));
  const most = Math.max(1, ...rows.map((x) => x.ids.length));
  return h(
    'div',
    { class: 'shared-list' },
    rows.length
      ? h('ul', { class: 'places with-more' }, ...rows.slice(0, 200).map(({ list, ids }) => {
          const li = s.barRow(list.name || list.id, ids, most);
          li.append(h('span', { class: 'muted small' }, list.members === null ? '' : t(`${formatNumber(list.members)} members`, `${formatNumber(list.members)} miembros`)), h('button', { class: 'link-btn small', type: 'button', onclick: () => s.onList(list) }, t('Who else is in it?…', '¿Quién más está?…')));
          return li;
        }))
      : h('p', { class: 'muted' }, t('They are in no public list.', 'No están en ninguna lista pública.')),
  );
}

/** Bars per hour, if they were asked for, and a dot for each tweet, on the same clock. */
function timeline(s: Stage, points: Moment[], counts?: HourCounts): SVGElement {
  const width = Math.max(300, s.width - 60);
  const times = points.map((x) => Date.parse(x.at));
  const start = counts?.hours.length ? Date.parse(counts.start) : Infinity;
  let from = Math.min(start, ...times);
  let to = Math.max(counts?.hours.length ? start + counts.hours.length * HOUR : -Infinity, ...times);
  const room = Math.max(60_000, (to - from) * 0.02);
  from -= room;
  to += room;
  const x = (ms: number) => ((ms - from) / (to - from)) * width;
  const r = points.length > 200 ? 3 : 5;
  const sorted = [...points].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const xs = sorted.map((p) => x(Date.parse(p.at)));
  const ys = pile(xs, r);
  const dotsTall = points.length ? Math.max(...ys) + 2 * r + 8 : 0;
  const barsTall = counts?.hours.length ? 70 : 0;
  const most = Math.max(1, ...(counts?.hours ?? []).map((n) => n ?? 0));
  const bars = (counts?.hours ?? []).flatMap((n, i) => {
    if (!n) return [];
    const tall = (62 * n) / most;
    const left = x(start + i * HOUR);
    const bar = svg('rect', { class: 'time-bar', x: left, width: Math.max(1, x(start + (i + 1) * HOUR) - left - 1), y: barsTall - tall, height: tall });
    bar.append(svg('title', {}, `${formatDateTime(new Date(start + i * HOUR).toISOString())}: ${tweetsText(n)}`));
    return [bar];
  });
  const base = barsTall + dotsTall;
  const dots = sorted.map((p, i) => {
    const who = s.data.graph.get(p.author);
    const dot = svg('circle', { class: `time-dot${s.chosen.has(p.author) ? ' chosen' : ''}`, cx: xs[i], cy: base - r - 3 - ys[i], r, 'data-id': p.author });
    dot.append(svg('title', {}, `@${who?.username ?? '?'} · ${new Intl.DateTimeFormat(getLang(), { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(p.at))}`));
    dot.addEventListener('click', () => s.onSelect(p.author));
    return dot;
  });
  const short = to - from < 2 * DAY;
  const spots = Math.max(2, Math.min(7, Math.floor(width / 110)));
  const labels = Array.from({ length: spots }, (_, i) => {
    const ms = from + ((i + 0.5) / spots) * (to - from);
    return svg('text', { x: x(ms), y: base + 16, 'text-anchor': 'middle' }, new Intl.DateTimeFormat(getLang(), short ? { hour: 'numeric', minute: '2-digit', ...(to - from < HOUR ? { second: '2-digit' as const } : {}) } : { day: 'numeric', month: 'short' }).format(ms));
  });
  return svg('svg', { class: 'timeline', width, height: base + 22, role: 'img', 'aria-label': t('Tweets over time', 'Tuits en el tiempo') }, ...bars, svg('line', { x1: 0, x2: width, y1: base, y2: base, class: 'time-base' }), ...dots, ...labels);
}

/** Those a few seconds apart, to choose them. It may be a coincidence. */
function together(s: Stage, points: Moment[]): HTMLElement | null {
  const groups = bursts(points);
  return groups.length
    ? h('ul', { class: 'bursts' }, ...groups.slice(0, 5).map((g) => h('li', {}, h('button', { class: 'chip', type: 'button', onclick: (e: MouseEvent) => s.choose(g.ids, g.ids.every((id) => s.chosen.has(id)), e) }, t(`${g.ids.length} profiles within ${g.seconds} s`, `${g.ids.length} perfiles en ${g.seconds} s`)), h('span', { class: 'muted small' }, ` ${formatDateTime(g.at)}`))))
    : null;
}

const actions = (s: Stage, ids: string[], ...more: Child[]) =>
  h(
    'div',
    { class: 'topic-actions' },
    ids.length ? h('button', { class: 'btn small', type: 'button', 'aria-pressed': String(ids.every((id) => s.chosen.has(id))), onclick: (e: MouseEvent) => s.choose(ids, ids.every((id) => s.chosen.has(id)), e) }, t(`Choose all ${ids.length}`, `Elegir a los ${ids.length}`)) : null,
    ids.length ? h('button', { class: 'btn small', type: 'button', onclick: () => s.gallery(ids) }, t('See who they are', 'Ver quiénes son')) : null,
    ...more,
  );

/** What the person asked X about: words, mentions, answers, and groups of people. */
export function topicsView(s: Stage): HTMLElement {
  const topics = s.data.topics;
  const find = h('button', { class: 'btn small', type: 'button', onclick: () => s.onWords('') }, icon('plus', 15), t('Hashtag, link or phrase…', 'Hashtag, enlace o frase…'));
  if (!topics.length) return empty(h('p', {}, t('Here you will see how much something is used and who tweets it, who mentions a profile or answers a post, and the groups you get.', 'Aquí verás cuánto se usa algo y quiénes lo publican, quiénes mencionan a un perfil o responden un tuit, y los grupos que traigas.')), find);
  const inSight = new Set(s.seen.map((p) => p.id));
  const card = ({ topic, name }: { topic: Topic; name: string }) => {
    const uses = topic.uses.filter((u) => inSight.has(u.author));
    const ids = peopleOf(topic).filter((id) => inSight.has(id));
    const peak = topic.counts && peakOf(topic.counts);
    const dates = [topic.counts?.at, topic.usesAt, topic.peopleAt].filter((x) => x !== undefined).sort();
    return h(
      'article',
      { class: 'topic', 'data-id': topic.id },
      h('h3', {}, name),
      h('p', { class: 'muted small' }, [topic.counts ? tweetsText(totalOf(topic.counts)) : '', ids.length ? peopleText(ids.length) : '', t(`asked ${formatDateTime(dates.at(-1) ?? '')}`, `consultado el ${formatDateTime(dates.at(-1) ?? '')}`)].filter(Boolean).join(' · ')),
      peak ? h('p', {}, t(`Peak: ${tweetsText(peak.count)} in one hour, ${formatDateTime(new Date(peak.at).toISOString())}.`, `Pico: ${tweetsText(peak.count)} en una hora, ${formatDateTime(new Date(peak.at).toISOString())}.`)) : null,
      uses.length || topic.counts?.hours.length ? timeline(s, uses, topic.counts) : null,
      topic.counts && uses.length ? h('p', { class: 'muted small' }, t('Bars: all the tweets, by hour. Dots: those you got.', 'Barras: todos los tuits, por hora. Puntos: los que trajiste.')) : null,
      together(s, uses),
      actions(
        s,
        ids,
        topic.people && topic.page?.state !== 'more' ? null : h('button', { class: 'btn small', type: 'button', onclick: () => s.onTopic(topic) }, t('Ask for more…', 'Consultar más…')),
        h('button', { class: 'btn small danger-ghost', type: 'button', onclick: () => s.onDropTopic(topic.id) }, icon('trash', 14), t('Remove', 'Quitar')),
      ),
    );
  };
  return h('div', { class: 'topics' }, h('p', {}, find), ...topics.map(card));
}

/** When each one reposted a post. */
export function timesView(s: Stage): HTMLElement {
  const posts = s.data.posts.filter((x) => x.post.times);
  if (!posts.length) return empty(h('p', {}, t('You haven’t asked for the time of any repost yet.', 'Aún no has consultado la hora de ningún repost.')), h('p', {}, t('Open a post from “Reposts…” and press “Ask for more…”.', 'Abre un tuit desde “Reposts…” y pulsa “Consultar más…”.')));
  const inSight = new Set(s.seen.map((p) => p.id));
  return h('div', { class: 'topics' }, ...posts.map(({ id, name, post }) => {
    const all = Object.entries(post.times!).map(([author, at]) => ({ author, at }));
    const here = all.filter((x) => inSight.has(x.author));
    const unknown = all.filter((x) => !s.data.graph.has(x.author)).length;
    return h(
      'article',
      { class: 'topic', 'data-id': id },
      h('h3', {}, name),
      h('p', { class: 'muted small' }, `${peopleText(here.length)} · ${t(`asked ${formatDateTime(post.timesAt!)}`, `consultado el ${formatDateTime(post.timesAt!)}`)}`, unknown ? t(` · ${unknown} more you don’t have in your project`, ` · ${unknown} más que no tienes en tu proyecto`) : ''),
      here.length ? timeline(s, here) : null,
      together(s, here),
      actions(s, here.map((x) => x.author), h('button', { class: 'btn small', type: 'button', onclick: () => s.onPost(id) }, t('Ask for more…', 'Consultar más…'))),
    );
  }));
}
