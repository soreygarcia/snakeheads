import type { Project, Spend, SpendKind } from '../data/model';
import { byDay, byKind, sumOf, type Day, type Sum } from '../data/spending';
import { getLang, t } from '../i18n';
import { showDialog } from './dialogs';
import { h, type Child } from './dom';
import { formatDate, formatNumber, formatTime, formatUsd } from './format';

const kindName = (kind: SpendKind): string =>
  ({
    followers: t('Followers', 'Seguidores'),
    following: t('Following', 'Seguidos'),
    reposts: t('Reposts', 'Reposts'),
    user: t('Single profiles', 'Perfiles sueltos'),
    other: t('Kind unknown', 'Sin tipo conocido'),
  })[kind];

const counts = ({ requests, profiles }: Sum): string =>
  `${requests === 1 ? t('1 request', '1 consulta') : t(`${formatNumber(requests)} requests`, `${formatNumber(requests)} consultas`)} · ${profiles === 1 ? t('1 profile', '1 perfil') : t(`${formatNumber(profiles)} profiles`, `${formatNumber(profiles)} perfiles`)}`;

/** What the project has cost over time: in total, by kind of request and by date. */
export function spendingDialog(project: Project): void {
  const list = project.spending;
  const total = sumOf(list);
  const kinds = byKind(list);
  const days = byDay(list);
  const row = (name: string, sum: Sum, most: number): Child[] => [
    h('span', { class: 'spend-name' }, name),
    h('span', { class: 'spend-track', 'aria-hidden': 'true' }, h('span', { class: 'spend-bar', style: `width:${most ? (100 * sum.usd) / most : 0}%` })),
    h('b', {}, `~${formatUsd(sum.usd)}`),
    h('span', { class: 'spend-counts' }, counts(sum)),
  ];
  const about = (x: Spend): string => {
    if (!x.about) return '';
    if (x.kind === 'reposts') {
      const post = project.posts.find((p) => p.id === x.about);
      return post ? post.name || (post.author && `@${post.author}`) : '';
    }
    const p = project.profiles.find((p) => p.id === x.about);
    return p ? `@${p.username}` : '';
  };
  const line = (x: Spend) =>
    h(
      'li',
      {},
      h('span', { class: 'spend-time' }, formatTime(Date.parse(x.at))),
      h('span', { class: 'spend-what' }, [kindName(x.kind), about(x)].filter(Boolean).join(' · '), x.unsure ? h('em', {}, t(' No answer came: X may have charged it', ' No llegó respuesta: X pudo cobrarla')) : null),
      h('span', { class: 'spend-profiles' }, x.profiles === 1 ? t('1 profile', '1 perfil') : t(`${x.profiles} profiles`, `${x.profiles} perfiles`)),
      h('b', {}, `~${formatUsd(x.usd)}`),
    );
  const months = new Map<string, Day[]>();
  for (const d of days) months.set(d.day.slice(0, 7), [...(months.get(d.day.slice(0, 7)) ?? []), d]);
  const mostKind = Math.max(0, ...kinds.map((k) => k.sum.usd));
  const mostDay = Math.max(0, ...days.map((d) => d.sum.usd));
  const monthName = (month: string) => new Intl.DateTimeFormat(getLang(), { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00`));
  // The year is in the heading of its month.
  const dayName = (at: string) => new Intl.DateTimeFormat(getLang(), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(at));

  const dialog = showDialog({
    title: t('Spending history', 'Historial de gasto'),
    className: 'spending',
    body: list.length
      ? [
          h('p', { class: 'spend-total' }, h('strong', {}, `~${formatUsd(total.usd)}`), h('span', {}, `${counts(total)} · ${t('since', 'desde el')} ${formatDate(list.reduce((a, x) => (Date.parse(x.at) < Date.parse(a) ? x.at : a), list[0].at))}`)),
          project.example ? h('p', { class: 'muted' }, t('Invented example: none of this was paid.', 'Ejemplo inventado: nada de esto se pagó.')) : null,
          h('h3', {}, t('By kind of request', 'Por tipo de consulta')),
          h('ul', { class: 'spend-rows' }, ...kinds.map(({ kind, sum }) => h('li', { class: 'spend-row' }, ...row(kindName(kind), sum, mostKind)))),
          h('h3', {}, t('By date', 'Por fecha')),
          ...[...months].flatMap(([month, its]) => [
            h('p', { class: 'spend-month' }, h('span', {}, monthName(month)), h('b', {}, `~${formatUsd(sumOf(its.flatMap((d) => d.spends)).usd)}`)),
            ...its.map((d) => h('details', { class: 'spend-day' }, h('summary', { class: 'spend-row' }, ...row(dayName(d.spends[0].at), d.sum, mostDay)), h('ul', {}, ...d.spends.map(line)))),
          ]),
          list.some((x) => x.guess)
            ? h('p', { class: 'muted' }, t('What came before this history was worked out from the dates in your file, at the current price. Some may be missing.', 'Lo anterior a este historial se calculó con las fechas de tu archivo y el precio actual. Puede faltar algo.'))
            : null,
          h('p', { class: 'muted' }, t('Approximate amounts. What X really charged is at console.x.com. The history is saved in the project file.', 'Valores aproximados. Lo que X cobró de verdad está en console.x.com. El historial se guarda en el archivo del proyecto.')),
        ]
      : [h('p', {}, t('Nothing spent in this project yet. Each request that brings profiles will appear here with its date and cost.', 'Aún no hay gastos en este proyecto. Cada consulta que traiga perfiles saldrá aquí con su fecha y su costo.'))],
  });
  // The focus starts on the button at the end: a long history still opens at its total.
  for (const el of [dialog, ...dialog.children]) el.scrollTop = 0;
}
