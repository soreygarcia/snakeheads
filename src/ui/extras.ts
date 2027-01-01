import { FOR_POST, FOR_PROFILE, aboutId, billOf, howManyOf, needsTopic, parseTopic, topicIdeas, wordsOf, type About, type ExtraKind } from '../data/extras';
import { costOf, type Bill } from '../data/gate';
import type { Post, Profile, Project, Settings, Topic } from '../data/model';
import type { ChartId } from '../data/patterns';
import { t } from '../i18n';
import { errorLine, showDialog } from './dialogs';
import { h, type Child } from './dom';
import { formatDateTime, formatUsd } from './format';
import { icon } from './icons';
import { priceNote } from './prices';

export interface Choice {
  kind: ExtraKind;
  topic?: About;
  /** Tweets newer than those already here, or older. */
  span?: 'new' | 'old';
}

/** What the checks are about, and what is already here. */
export interface ExtrasFor {
  profile?: Profile | null;
  post?: Post | null;
  topics: Topic[];
  settings: Settings;
  /** Already written, to ask for more of it. */
  words?: string;
  only?: ExtraKind[];
  /** Checked from the start: the person just asked for it. */
  start?: ExtraKind[];
}

export const topicTitle = (x: Pick0, names: { profile(id: string): string | undefined; post(id: string): string | undefined }): string => {
  switch (x.kind) {
    case 'mentions':
      return t(`Mention ${names.profile(x.text) ?? 'a profile'}`, `Mencionan a ${names.profile(x.text) ?? 'un perfil'}`);
    case 'replies':
      return t(`Answered: ${names.post(x.text) ?? 'a post'}`, `Respondieron: ${names.post(x.text) ?? 'un tuit'}`);
    case 'list':
      return t(`List: ${x.name || x.text}`, `Lista: ${x.name || x.text}`);
    case 'affiliates':
      return t(`Affiliated with ${names.profile(x.text) ?? 'an organization'}`, `Afiliadas a ${names.profile(x.text) ?? 'una organización'}`);
    case 'found':
      return t(`Found by “${x.text}”`, `Encontrados con “${x.text}”`);
    default:
      return wordsOf({ kind: x.kind, text: x.text });
  }
};
type Pick0 = Pick<Topic, 'kind' | 'text' | 'name'>;

/** How profiles and posts are called in the titles of topics. */
export const namesIn = (project: Project) => ({
  profile: (id: string) => {
    const p = project.profiles.find((x) => x.id === id);
    return p && `@${p.username}`;
  },
  post: (id: string) => {
    const x = project.posts.find((y) => y.id === id);
    return x && (x.name || (x.author ? t(`post by @${x.author}`, `tuit de @${x.author}`) : undefined));
  },
});

/** The screen where each thing is looked at. Nothing is offered without one. */
export const SCREEN: Record<ExtraKind, ChartId> = { rhythm: 'week', tweets: 'amplified', mentions: 'topics', lists: 'lists', affiliates: 'topics', count: 'topics', people: 'topics', times: 'times', replies: 'topics' };

export function extraName(kind: ExtraKind, n: number): string {
  switch (kind) {
    case 'rhythm':
      return t('Its tweets per hour, last 7 days', 'Cuántos tuits publicó por hora, últimos 7 días');
    case 'tweets':
      return t(`Its latest ${n} tweets`, `Sus últimos ${n} tuits`);
    case 'mentions':
      return t(`Who mentions it, latest ${n}`, `Quiénes la mencionan, últimos ${n}`);
    case 'lists':
      return t(`Public lists it is in, up to ${n}`, `Listas públicas donde está, hasta ${n}`);
    case 'affiliates':
      return t(`Accounts affiliated with it, up to ${n}`, `Cuentas afiliadas a ella, hasta ${n}`);
    case 'count':
      return t('How much a hashtag, link or phrase was used', 'Cuánto se usó un hashtag, enlace o frase');
    case 'people':
      return t(`Who tweeted that hashtag, link or phrase, up to ${n}`, `Quiénes publicaron ese hashtag, enlace o frase, hasta ${n}`);
    case 'times':
      return t(`At what time each one reposted it, up to ${n}`, `A qué hora lo reposteó cada quien, hasta ${n}`);
    case 'replies':
      return t(`Who answered it, up to ${n}`, `Quiénes respondieron, hasta ${n}`);
  }
}

const hintOf = (kind: ExtraKind): string =>
  ({
    rhythm: t('To compare hours and see who posts at the same time.', 'Para comparar horarios y ver quiénes publican a la vez.'),
    tweets: t('Who it reposts, answers and quotes, and what it repeats. Not what they say.', 'A quién repostea, responde y cita, y qué repite. No lo que dicen.'),
    mentions: t('They come to your project, loose if nothing joins them.', 'Llegan a tu proyecto, sueltos si nada los une.'),
    lists: t('To see who shares lists. You can then get the members of one.', 'Para ver quiénes comparten listas. Después puedes traer los miembros de una.'),
    affiliates: t('Only organizations verified by X have them.', 'Solo las tienen las organizaciones verificadas por X.'),
    count: t('By hour, last 7 days: it shows the peaks.', 'Por hora, últimos 7 días: muestra los picos.'),
    people: t('Last 7 days. They come to your project, loose if nothing joins them.', 'Últimos 7 días. Llegan a tu proyecto, sueltos si nada los une.'),
    times: t('To see those that happened seconds apart.', 'Para ver los que pasaron con segundos de diferencia.'),
    replies: t('Last 7 days only. They come to your project.', 'Solo de los últimos 7 días. Llegan a tu proyecto.'),
  })[kind];

/** When it last came, and the tweets there are, to ask only for what is missing. */
function hadOf(kind: ExtraKind, x: ExtrasFor, topic: About | null): { at?: string; list?: { id: string }[]; done?: boolean } {
  const find = (about: About) => x.topics.find((y) => y.id === about.id);
  const { profile: p, post } = x;
  if (kind === 'count' || kind === 'people') {
    const y = topic ? find(topic) : undefined;
    return kind === 'count' ? { at: y?.counts?.at } : { at: y?.usesAt, list: y?.uses };
  }
  if (post) {
    if (kind === 'times') return { at: post.timesAt, done: post.timesPage?.state === 'done' };
    const y = find(aboutId('replies', post.id));
    return { at: y?.usesAt, list: y?.uses };
  }
  if (!p) return {};
  if (kind === 'rhythm') return { at: p.activity?.at };
  if (kind === 'tweets') return { at: p.tweetsAt, list: p.tweets };
  if (kind === 'lists') return { at: p.listsAt, done: p.listsPage?.state === 'done' };
  const y = find(aboutId(kind === 'mentions' ? 'mentions' : 'affiliates', p.id));
  return kind === 'mentions' ? { at: y?.usesAt, list: y?.uses } : { at: y?.peopleAt, done: y?.page?.state === 'done' };
}

/** The same checks in every dialog: all off, each with its price. */
export function extraChecks(x: ExtrasFor, changed: () => void) {
  const { settings } = x;
  const kinds = x.only ?? (x.post ? FOR_POST : FOR_PROFILE);
  const words = h('input', { class: 'input', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '200', value: x.words ?? '', placeholder: t('#hashtag, link or phrase', '#hashtag, enlace o frase'), 'aria-label': t('Hashtag, link or phrase', 'Hashtag, enlace o frase') });
  const ideas = x.profile ? topicIdeas(x.profile) : [];
  const wordsBox = h(
    'div',
    { class: 'extra-words' },
    words,
    ideas.length ? h('div', { class: 'chips' }, ...ideas.map((idea) => h('button', { class: 'chip', type: 'button', onclick: () => {
      words.value = idea;
      update();
    } }, idea))) : null,
  );
  const rows = kinds.map((kind) => {
    const box = h('input', { type: 'checkbox', 'data-extra': kind });
    const span = h('select', { class: 'input', 'aria-label': t('Which ones', 'Cuáles') }, h('option', { value: 'new' }, t('Only what is new', 'Solo lo nuevo')), h('option', { value: 'old' }, t('Older ones', 'Los más antiguos')));
    const had = h('p', { class: 'extra-had' });
    const closed = !!x.profile?.protected && (kind === 'rhythm' || kind === 'tweets');
    box.disabled = closed;
    box.addEventListener('change', () => update());
    const el = h(
      'li',
      {},
      h('label', {}, box, h('span', { class: 'extra-name' }, extraName(kind, howManyOf(kind, settings)), h('small', {}, closed ? t('The account is private.', 'La cuenta es privada.') : hintOf(kind))), h('b', {}, `~${formatUsd(costOf(billOf(kind, settings), settings))}`)),
      h('div', { class: 'extra-more' }, had, span),
    );
    return { kind, box, span, had, el };
  });
  const lastTopic = rows.filter((r) => needsTopic(r.kind)).at(-1);
  lastTopic?.el.append(wordsBox);
  const update = () => {
    const topic = parseTopic(words.value);
    wordsBox.hidden = !rows.some((r) => needsTopic(r.kind) && r.box.checked);
    for (const r of rows) {
      const { at, list, done } = hadOf(r.kind, x, topic);
      r.span.hidden = !r.box.checked || !list?.length;
      r.had.hidden = !at;
      r.had.textContent = at ? t(`You have it from ${formatDateTime(at)}.`, `Ya lo tienes, del ${formatDateTime(at)}.`) + (done ? t(' X had no more: asking again starts over and costs again.', ' X no tenía más: pedirlo otra vez empieza de cero y cuesta de nuevo.') : '') : '';
    }
    changed();
  };
  words.addEventListener('input', update);
  const el = h('ul', { class: 'extras' }, ...rows.map((r) => r.el));
  return {
    el,
    /** To be called once everything that `changed` uses is ready. */
    update,
    usd: () => rows.reduce((sum, r) => sum + (r.box.checked ? costOf(billOf(r.kind, settings), settings) : 0), 0),
    any: () => rows.some((r) => r.box.checked),
    check(...kinds: ExtraKind[]) {
      for (const r of rows) if (kinds.includes(r.kind)) r.box.checked = true;
      update();
    },
    /** What was chosen, or null after saying what is missing. */
    picks(error: ReturnType<typeof errorLine>): Choice[] | null {
      const chosen = rows.filter((r) => r.box.checked);
      const topic = parseTopic(words.value);
      if (chosen.some((r) => needsTopic(r.kind)) && !topic) {
        error.show(t('Write the #hashtag, the link or a phrase of 3 letters or more.', 'Escribe el #hashtag, el enlace o una frase de 3 letras o más.'), words);
        return null;
      }
      return chosen.map((r) => ({ kind: r.kind, ...(needsTopic(r.kind) ? { topic: topic! } : {}), ...(hadOf(r.kind, x, topic).list?.length ? { span: r.span.value as 'new' | 'old' } : {}) }));
    },
  };
}

/** What else to ask about something already in the project. */
export function extrasDialog(o: ExtrasFor & { title: string; note: string | null; /** What is wrong with spending this much, if anything. */ problem: (usd: number) => string | null; go: (picks: Choice[]) => void }): void {
  const error = errorLine();
  const cost = h('p', { class: 'cost-line', 'aria-live': 'polite' });
  const checks = extraChecks(o, () => {
    error.clear();
    cost.textContent = t(`In total, about ${formatUsd(checks.usd())} at most.`, `En total, cerca de ${formatUsd(checks.usd())} como máximo.`);
  });
  if (o.start) checks.check(...o.start);
  else checks.update();
  showDialog({
    title: o.title,
    form: true,
    className: 'extras-dialog',
    body: [h('p', { class: 'muted' }, t('Choose only what you need: each one is paid apart.', 'Elige solo lo que necesites: cada cosa se paga aparte.')), checks.el, cost, priceNote(o.settings), o.note ? h('p', { class: 'field-hint' }, o.note) : null, error.el],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Ask X', 'Consultar'),
        primary: true,
        onClick: () => {
          error.clear();
          if (!checks.any()) return error.show(t('Choose at least one.', 'Elige al menos una.'));
          const picks = checks.picks(error);
          if (!picks) return false;
          const problem = o.problem(checks.usd());
          if (problem) return error.show(problem);
          o.go(picks);
          return;
        },
      },
    ],
  });
}

/** One of the requests the person chose, in the order they go out. */
export interface Step {
  name: string;
  bill: Bill;
  screen: ChartId;
  /** Waits its turn, asks, and keeps the answer. */
  run(): Promise<{ ok: boolean; text: string; /** The ones after it wouldn't work either. */ stop?: boolean }>;
}

/** Goes through what the person chose, one at a time, and can be stopped. */
export function stepsDialog(steps: Step[], open: (screen: ChartId) => void): Promise<void> {
  return new Promise((resolve) => {
    let stopped = false;
    const rows = steps.map((s) => {
      const mark = h('span', { class: 'step-mark', 'aria-hidden': 'true' });
      const say = h('small', {}, t('Waiting', 'En espera'));
      const el: HTMLElement = h('li', {}, mark, h('span', {}, s.name, say));
      return { el, mark, say };
    });
    const set = (i: number, state: 'going' | 'done' | 'failed' | 'left', text: string, ...more: Child[]) => {
      const { el, mark, say } = rows[i];
      el.dataset.state = state;
      mark.replaceChildren(icon(state === 'going' ? 'spinner' : state === 'done' ? 'check' : state === 'failed' ? 'alert' : 'minus', 16));
      say.textContent = text;
      for (const x of more) if (x instanceof Node) el.append(x);
    };
    const button = h('button', { class: 'btn', type: 'button' }, t('Stop after this one', 'Parar después de esta'));
    const dialog = showDialog({
      title: t('Asking X', 'Consultando a X'),
      className: 'steps-dialog',
      form: true,
      body: [h('p', { class: 'muted' }, t('One at a time, with a pause of 3 seconds.', 'Una a la vez, con 3 segundos de pausa.')), h('ol', { class: 'steps', 'aria-live': 'polite' }, ...rows.map((r) => r.el))],
      actions: [],
      onClose: () => {
        stopped = true;
        resolve();
      },
    });
    dialog.querySelector('.modal-actions')!.append(button);
    button.addEventListener('click', () => {
      if (stopped) return dialog.close();
      stopped = button.disabled = true;
    });
    void (async () => {
      for (const [i, s] of steps.entries()) {
        if (stopped) {
          set(i, 'left', t('Not asked', 'No se consultó'));
          continue;
        }
        set(i, 'going', t('Asking…', 'Consultando…'));
        const result = await s.run();
        set(i, result.ok ? 'done' : 'failed', result.text, result.ok ? h('button', { class: 'btn small', type: 'button', onclick: () => {
          stopped = true;
          dialog.close();
          open(s.screen);
        } }, t('See it', 'Verlo')) : null);
        if (result.stop) stopped = true;
      }
      stopped = true;
      button.disabled = false;
      button.classList.add('primary');
      button.textContent = t('Close', 'Cerrar');
      if (dialog.isConnected) button.focus();
    })();
  });
}

