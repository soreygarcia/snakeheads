import { t } from '../i18n';
import { h, portal, type Child } from './dom';
import { icon, logo } from './icons';
import { CATEGORY_PALETTE, cleanSettings, MAX_PER_CLICK, type Category, type Settings } from '../data/model';
import type { Credentials } from '../data/file';
import type { Profile } from '../data/model';
import { parseWords } from '../data/extras';
import { extraChecks, type Choice, type ExtrasFor } from './extras';
import { MIN_PASSWORD } from '../data/crypto';
import { newId } from '../data/project';
import { formatUsd } from './format';
import { priceNote } from './prices';

export interface DialogAction {
  label: string;
  primary?: boolean;
  danger?: boolean;
  /** Return false to keep the dialog open. While a promise is pending the dialog stays, with its buttons off. */
  onClick?: () => boolean | void | Promise<boolean | void>;
}

export interface DialogOptions {
  title: string;
  body: Child[];
  actions?: DialogAction[];
  className?: string;
  /** Has fields: Enter runs the primary action and clicking outside doesn't close it. */
  form?: boolean;
  initialFocus?: HTMLElement;
  onClose?: () => void;
}

export function showDialog(options: DialogOptions): HTMLDialogElement {
  const titleId = `dialog-${newId()}`;
  let primary: HTMLButtonElement | null = null;
  let working = false;
  const buttons = (options.actions ?? [{ label: t('Close', 'Cerrar'), primary: true }]).map((a) => {
    const button = h('button', { class: `btn${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}`, type: 'button' }, a.label);
    button.addEventListener('click', () => {
      if (working) return;
      const result = a.onClick?.();
      if (!(result instanceof Promise)) {
        if (result !== false) dialog.close();
        return;
      }
      working = true;
      for (const b of buttons) b.disabled = true;
      button.replaceChildren(h('span', { class: 'busy-spin' }, icon('spinner', 16)), a.label);
      const done = () => {
        working = false;
        for (const b of buttons) b.disabled = false;
        button.replaceChildren(a.label);
      };
      result.then(
        (r) => {
          done();
          if (r !== false) dialog.close();
        },
        done,
      );
    });
    if (a.primary) primary = button;
    return button;
  });
  const dialog = h(
    'dialog',
    { class: `modal ${options.form ? 'modal-form' : ''} ${options.className ?? ''}`, 'aria-labelledby': titleId },
    h('div', { class: 'modal-head' }, h('h2', { id: titleId }, options.title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close', 'Cerrar'), onclick: () => !working && dialog.close() }, icon('close'))),
    h('div', { class: 'modal-body' }, ...options.body),
    h('div', { class: 'modal-actions' }, ...buttons),
  );
  dialog.addEventListener('cancel', (e) => {
    if (working) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    options.onClose?.();
  });
  if (!options.form) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog && !working) dialog.close();
    });
  } else {
    dialog.addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement;
      if (e.key === 'Enter' && el instanceof HTMLInputElement && !['checkbox', 'radio', 'color'].includes(el.type)) {
        e.preventDefault();
        primary?.click();
      }
    });
  }
  portal().append(dialog);
  dialog.showModal();
  (options.initialFocus ?? (primary as HTMLButtonElement | null))?.focus();
  return dialog;
}

export function confirmDialog(o: { title: string; message: Child[]; confirmLabel: string; cancelLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    let yes = false;
    showDialog({
      title: o.title,
      body: o.message.map((m) => h('p', {}, m)),
      actions: [{ label: o.cancelLabel ?? t('Cancel', 'Cancelar') }, { label: o.confirmLabel, primary: true, danger: o.danger, onClick: () => void (yes = true) }],
      onClose: () => resolve(yes),
    });
  });
}

let fieldSeq = 0;
export function field(label: string, input: HTMLElement, hint?: Child): HTMLElement {
  input.id ||= `field-${++fieldSeq}`;
  const hintEl = hint ? h('p', { class: 'field-hint', id: `${input.id}-hint` }, hint) : null;
  if (hintEl) input.setAttribute('aria-describedby', hintEl.id);
  return h('div', { class: 'field' }, h('label', { for: input.id }, label), input, hintEl);
}

/** A line for a problem in a form; hidden until there is one. */
export function errorLine(): { el: HTMLElement; show(text: string, input?: HTMLElement): false; clear(): void } {
  const el = h('p', { class: 'form-error', role: 'alert', hidden: true });
  let marked: HTMLElement | undefined;
  const clear = () => {
    el.hidden = true;
    marked?.removeAttribute('aria-invalid');
    marked = undefined;
  };
  return {
    el,
    clear,
    show(text, input) {
      clear();
      el.textContent = text;
      el.hidden = false;
      if (input) {
        marked = input;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
      return false;
    },
  };
}

const secretInput = (attrs: Record<string, unknown> = {}) =>
  h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'data-1p-ignore': true, 'data-lpignore': 'true', ...attrs });

/** What X charges and who controls it, shown where the keys are typed. */
function costNotice(settings: Settings): HTMLElement {
  const { perClick, capUsd, pricePerProfile } = settings;
  const some = formatUsd(perClick * pricePerProfile);
  return h(
    'div',
    { class: 'notice warn cost-notice' },
    icon('info', 18),
    h(
      'div',
      {},
      h('strong', {}, t('X charges your account for each profile', 'X cobra a tu cuenta por cada perfil')),
      h(
        'ul',
        {},
        h('li', {}, t(`About ${formatUsd(pricePerProfile)} per profile: ${perClick} followers, about ${some}. X can change the price.`, `Cerca de ${formatUsd(pricePerProfile)} por perfil: ${perClick} seguidores, cerca de ${some}. X puede cambiar el precio.`), ' ', priceNote(settings)),
        h('li', {}, t('You need credits in X. Set a spending limit there too.', 'Necesitas créditos en X. Pon allá también un límite de gasto.')),
        h('li', {}, t(`This app stops at about ${formatUsd(capUsd)} each time you use it. You can change it.`, `Esta app para cerca de los ${formatUsd(capUsd)} cada vez que la usas. Puedes cambiarlo.`)),
      ),
      h('a', { href: 'https://console.x.com', target: '_blank', rel: 'noopener noreferrer' }, t('See credits and limit at console.x.com', 'Ver créditos y límite en console.x.com')),
    ),
  );
}

/** Ask for the person's X keys and connect with them. `connect` returns a problem in words, or null when it worked. */
export function keysDialog(settings: Settings, connect: (keys: Credentials) => Promise<string | null>): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    let withToken = false;
    const key = secretInput({ maxlength: '200' });
    const secret = secretInput({ maxlength: '200' });
    const token = secretInput({ maxlength: '1000' });
    const error = errorLine();
    const pair = h('div', {}, field('Consumer Key (API Key)', key), field('Consumer Key Secret (API Key Secret)', secret));
    const single = h('div', { hidden: true }, field('Bearer Token', token));
    const other = h('button', { class: 'link-btn small', type: 'button', onclick: () => show(!withToken) });
    const hint = h('p', { class: 'field-hint' });
    const show = (useToken: boolean) => {
      withToken = useToken;
      error.clear();
      pair.hidden = useToken;
      single.hidden = !useToken;
      other.textContent = useToken ? t('Use Consumer Key and Secret', 'Usar Consumer Key y Secret') : t('X only gave me a Bearer Token', 'X solo me dio un Bearer Token');
      hint.textContent = useToken ? t('X checks it with your first request.', 'X lo comprueba con tu primera consulta.') : t('Connecting makes one request to X. It returns no profiles.', 'Conectar hace una consulta a X. No devuelve perfiles.');
    };
    show(false);
    showDialog({
      title: t('Connect with X', 'Conectar con X'),
      form: true,
      body: [
        h('p', {}, t('Use the keys of your own X app. ', 'Usa las claves de tu propia app de X. '), h('button', { class: 'link-btn', type: 'button', onclick: () => keysGuideDialog() }, t('How do I get them?', '¿Cómo las consigo?'))),
        costNotice(settings),
        pair,
        single,
        h('p', { class: 'keys-switch' }, other),
        notice('lock', t('Your keys are only sent to X and are forgotten when you close this window, unless you save them encrypted in your project.', 'Tus claves solo se envían a X y se olvidan al cerrar esta ventana, salvo que las guardes cifradas en tu proyecto.')),
        hint,
        error.el,
      ],
      actions: [
        { label: t('Cancel', 'Cancelar') },
        {
          label: t('Connect', 'Conectar'),
          primary: true,
          onClick: () => {
            error.clear();
            if (withToken) {
              if (!/^[\x21-\x7e]{20,1000}$/.test(token.value.trim())) return error.show(t('Paste the whole Bearer Token, without spaces.', 'Pega el Bearer Token completo, sin espacios.'), token);
            } else {
              if (!key.value.trim()) return error.show(t('Enter your Consumer Key.', 'Escribe tu Consumer Key.'), key);
              if (!secret.value.trim()) return error.show(t('Enter your Consumer Key Secret.', 'Escribe tu Consumer Key Secret.'), secret);
            }
            const keys: Credentials = withToken ? { bearer: token.value.trim() } : { key: key.value.trim(), secret: secret.value.trim() };
            return connect(keys).then((problem) => (problem ? error.show(problem) : void (ok = true)));
          },
        },
      ],
      initialFocus: key,
      onClose: () => {
        key.value = secret.value = token.value = '';
        resolve(ok);
      },
    });
  });
}

/** How to get the keys, following X's own guide (docs.x.com, December 2026). */
export function keysGuide(): HTMLElement {
  const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const step = (title: string, ...text: Child[]) => h('li', {}, h('strong', {}, title), h('p', {}, ...text));
  return h(
    'div',
    { class: 'keys-guide' },
    h(
      'ol',
      {},
      step(t('Sign in', 'Entra'), t('Go to ', 'Ve a '), link('https://console.x.com', 'console.x.com'), t(' with your X account and accept its agreement. Say truthfully what you’ll use it for.', ' con tu cuenta de X y acepta su acuerdo. Cuenta con la verdad para qué la vas a usar.')),
      step(t('Create your app', 'Crea tu app'), t('Click “New App” or “Create App” and fill in its name, description and use.', 'Pulsa “New App” o “Create App” y escribe su nombre, descripción y uso.'), ' ', h('b', {}, t('Already have an old one?', '¿Ya tienes una antigua?')), t(' Don’t make another: open it under “Apps”, go to “Keys and tokens” and regenerate the keys. The old ones stop working.', ' No crees otra: ábrela en “Apps”, entra a “Keys and tokens” y regenera las claves. Las anteriores dejan de servir.')),
      step(t('Save the keys', 'Guarda las claves'), t('Copy the API Key and its Secret: they’re the Consumer Key and Secret. If X only gives you a Bearer Token, that works too. X shows them once: keep them in a password manager and don’t share them.', 'Copia la API Key y su Secret: son la Consumer Key y su Secret. Si X solo te da un Bearer Token, también sirve. X las muestra una sola vez: guárdalas en un gestor de contraseñas y no las compartas.')),
      step(t('Add credits and a limit', 'Pon créditos y un límite'), t('Buy a few credits and set a spending limit. Leave auto-recharge off if you don’t want automatic charges.', 'Compra pocos créditos y pon un límite de gasto (“Spending limit”). Deja apagada la recarga automática (“Auto-recharge”) si no quieres cobros automáticos.')),
      step(t('Come back here', 'Vuelve aquí'), t('Click “New project” and paste your keys.', 'Pulsa “Proyecto nuevo” y pega tus claves.')),
    ),
    h('p', { class: 'muted small' }, t('X may change its screens. ', 'X puede cambiar sus pantallas. '), link('https://docs.x.com/x-api/getting-started/getting-access', t('X’s official guide', 'Guía oficial de X'))),
  );
}

function keysGuideDialog(): void {
  showDialog({ title: t('How to get your X keys', 'Cómo conseguir tus claves de X'), body: [keysGuide()] });
}

export function notice(name: Parameters<typeof icon>[0], text: Child, tone = ''): HTMLElement {
  return h('div', { class: `notice ${tone}` }, icon(name, 18), h('p', {}, text));
}

export const peopleNotice = () =>
  notice(
    'users',
    t(
      'These are real people’s profiles, and a suspicion isn’t proof. Don’t note down health, politics, religion or other sensitive matters, and don’t use this to single anyone out in public.',
      'Son perfiles de personas reales, y una sospecha no es una prueba. No anotes temas de salud, política, religión ni otros datos sensibles, y no uses esto para señalar a nadie en público.',
    ),
  );

function limitFields(s: Settings) {
  const perClick = h('input', { class: 'input', type: 'number', min: '1', max: MAX_PER_CLICK, step: '1', value: s.perClick, inputmode: 'numeric' });
  const cap = h('input', { class: 'input', type: 'number', min: '0', max: '1000', step: '0.1', value: s.capUsd, inputmode: 'decimal' });
  return {
    perClick,
    cap,
    row: h(
      'div',
      { class: 'field-row' },
      field(t('Profiles per click', 'Perfiles por clic'), perClick, t(`From 1 to ${MAX_PER_CLICK}`, `De 1 a ${MAX_PER_CLICK}`)),
      field(t('Most to spend per session (USD)', 'Tope de gasto por sesión (USD)'), cap, t('The app stops before going over it', 'La app para antes de pasarlo')),
    ),
    check(error: ReturnType<typeof errorLine>): boolean {
      const n = Number(perClick.value);
      if (!Number.isInteger(n) || n < 1 || n > MAX_PER_CLICK) return error.show(t(`Choose from 1 to ${MAX_PER_CLICK} profiles per click.`, `Elige de 1 a ${MAX_PER_CLICK} perfiles por clic.`), perClick);
      if (cap.value === '' || !(Number(cap.value) >= 0 && Number(cap.value) <= 1000)) return error.show(t('Enter an amount from 0 to 1000.', 'Escribe un valor de 0 a 1000.'), cap);
      return true;
    },
  };
}

/** Choose the head of a new project. `start` returns a problem in words, or null when it worked. */
export function newProjectDialog(settings: Settings, start: (username: string, settings: Settings) => Promise<string | null>, parse: (text: string) => string | null): void {
  const username = h('input', { class: 'input', type: 'text', placeholder: '@', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '80' });
  const limits = limitFields(settings);
  const error = errorLine();
  showDialog({
    title: t('New project', 'Proyecto nuevo'),
    form: true,
    body: [
      field(t('Main profile (the head)', 'Perfil principal (el head)'), username, t('Username on X, or a link to the profile', 'Usuario en X, o un enlace al perfil')),
      limits.row,
      peopleNotice(),
      h('p', { class: 'cost-line' }, t(`This asks X for 1 profile · about ${formatUsd(settings.pricePerProfile)}`, `Esto le pide a X 1 perfil · cerca de ${formatUsd(settings.pricePerProfile)}`)),
      priceNote(settings),
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Get profile', 'Traer perfil'),
        primary: true,
        onClick: () => {
          error.clear();
          const name = parse(username.value);
          if (!name) return error.show(t('Enter a username like @name: letters, numbers and _, up to 15.', 'Escribe un usuario como @nombre: letras, números y _, hasta 15.'), username);
          if (!limits.check(error)) return false;
          return start(name, cleanSettings({ ...settings, perClick: Number(limits.perClick.value), capUsd: Number(limits.cap.value) })).then((problem) => (problem ? error.show(problem) : undefined));
        },
      },
    ],
    initialFocus: username,
  });
}

/** Limits, what this session has used, and the keys. */
/** One more profile for the open project, by hand. The main one doesn't change. */
export function addProfileDialog(o: { note: string | null; /** Already written, to confirm or change. */ name: string; usd: number; known: (username: string) => Profile | null; parse: (text: string) => string | null; extras: Omit<ExtrasFor, 'profile' | 'post'>; /** Look for profiles by a word. */ find: () => void; add: (username: string, picks: Choice[], usd: number) => Promise<string | null> }): void {
  const username = h('input', { class: 'input', type: 'text', placeholder: '@', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '80', value: o.name });
  const cost = h('p', { class: 'cost-line', 'aria-live': 'polite' });
  const error = errorLine();
  const say = () => {
    const name = o.parse(username.value);
    const extra = checks.usd();
    const had = name && o.known(name);
    cost.textContent = extra ? t(`In total, about ${formatUsd(extra + (had ? 0 : o.usd))} at most.`, `En total, cerca de ${formatUsd(extra + (had ? 0 : o.usd))} como máximo.`) + (had ? t(' You already have the profile.', ' El perfil ya lo tienes.') : '') : had ? t(`You already have @${name}: this asks X for nothing.`, `Ya tienes a @${name}: esto no le pide nada a X.`) : t(`This asks X for 1 profile · about ${formatUsd(o.usd)}`, `Esto le pide a X 1 perfil · cerca de ${formatUsd(o.usd)}`);
  };
  const checks = extraChecks(o.extras, () => say());
  username.addEventListener('input', say);
  checks.update();
  const dialog = showDialog({
    title: t('Add a profile', 'Agregar un perfil'),
    form: true,
    body: [
      field(t('Profile', 'Perfil'), username, t('Username on X, or a link to the profile', 'Usuario en X, o un enlace al perfil')),
      h('p', { class: 'field-hint' }, t('Your main profile doesn’t change. This one may start loose: get its followers, a few at a time, and see whether they lead to it.', 'Tu perfil principal no cambia. Este puede empezar suelto: trae sus seguidores, de a pocos, y mira si llegan hasta él.')),
      h('button', { class: 'link-btn small', type: 'button', onclick: () => (dialog.close(), o.find()) }, t('Don’t know the username? Find profiles by a word…', '¿No sabes el usuario? Buscar perfiles por una palabra…')),
      h('details', { class: 'more-extras' }, h('summary', {}, t('What else do you want to ask?', '¿Qué más quieres consultar?')), h('p', { class: 'field-hint' }, t('Optional: each one is paid apart.', 'Opcional: cada cosa se paga aparte.')), checks.el),
      cost,
      priceNote(o.extras.settings),
      o.note ? h('p', { class: 'field-hint' }, o.note) : null,
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Add', 'Agregar'),
        primary: true,
        onClick: () => {
          error.clear();
          const name = o.parse(username.value);
          if (!name) return error.show(t('Enter a username like @name: letters, numbers and _, up to 15.', 'Escribe un usuario como @nombre: letras, números y _, hasta 15.'), username);
          const picks = checks.picks(error);
          if (!picks) return false;
          return o.add(name, picks, checks.usd()).then((problem) => (problem ? error.show(problem) : undefined));
        },
      },
    ],
    initialFocus: username,
  });
}

/** Profiles that X finds by a word in their name, username or biography. */
export function findDialog(o: { max: number; usd: number; settings: Settings; note: string | null; problem: () => string | null; go: (words: string) => void }): void {
  const words = h('input', { class: 'input', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '50' });
  const error = errorLine();
  showDialog({
    title: t('Find profiles by a word', 'Buscar perfiles por una palabra'),
    form: true,
    body: [
      field(t('Word', 'Palabra'), words, t('X chooses who comes. They arrive loose, in a group of their own.', 'X decide quiénes vienen. Llegan sueltos, en un grupo propio.')),
      h('p', { class: 'cost-line' }, t(`Up to ${o.max} profiles · about ${formatUsd(o.usd)} at most.`, `Hasta ${o.max} perfiles · cerca de ${formatUsd(o.usd)} como máximo.`)),
      priceNote(o.settings),
      o.note ? h('p', { class: 'field-hint' }, o.note) : null,
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Find', 'Buscar'),
        primary: true,
        onClick: () => {
          error.clear();
          const text = parseWords(words.value);
          if (!text) return error.show(t('Write from 2 to 50 letters or numbers, without signs.', 'Escribe de 2 a 50 letras o números, sin signos.'), words);
          const problem = o.problem();
          if (problem) return error.show(problem);
          o.go(text);
          return;
        },
      },
    ],
    initialFocus: words,
  });
}

export type Direction = 'follows' | 'followed' | 'both';

/** A connection the person saw by themselves, between two profiles already here. `add` returns what is wrong, if anything. */
export function noteDialog(o: { from: string; others: string[]; add: (other: string, direction: Direction) => string | null }): void {
  const choices: [Direction, string][] = [
    ['follows', t(`@${o.from} follows`, `@${o.from} sigue a`)],
    ['followed', t(`@${o.from} is followed by`, `A @${o.from} lo sigue`)],
    ['both', t(`@${o.from} and this one follow each other:`, `@${o.from} se sigue mutuamente con`)],
  ];
  const direction = h('select', { class: 'input' }, ...choices.map(([value, name]) => h('option', { value }, name)));
  const other = h('input', { class: 'input', type: 'text', placeholder: '@', list: 'note-others', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: '80' });
  const error = errorLine();
  showDialog({
    title: t('Note a connection', 'Anotar una conexión'),
    form: true,
    body: [
      field(t('Connection', 'Conexión'), direction),
      field(t('Other profile', 'Otro perfil'), other, t('Someone already in your project', 'Alguien que ya está en tu proyecto')),
      h('datalist', { id: 'note-others' }, ...o.others.map((name) => h('option', { value: `@${name}` }))),
      h('p', { class: 'field-hint' }, t('For something you saw on X. The app doesn’t check it, and shows it with a dashed line, as noted by you.', 'Para algo que viste en X. La app no lo comprueba, y lo muestra con línea punteada, como anotado por ti.')),
      h('p', { class: 'cost-line' }, t('This asks X for nothing.', 'Esto no le pide nada a X.')),
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Note', 'Anotar'),
        primary: true,
        onClick: () => {
          error.clear();
          const problem = o.add(other.value, direction.value as Direction);
          return problem ? error.show(problem, other) : undefined;
        },
      },
    ],
    initialFocus: other,
  });
}

export function limitsDialog(o: { settings: Settings; used: string; onHistory: () => void; connected: boolean; hasKeys: boolean; onSave: (s: Settings) => void; onForget: () => void; onConnect: () => void }): void {
  const limits = limitFields(o.settings);
  const price = h('input', { class: 'input', type: 'number', min: '0.001', max: '1', step: '0.001', value: o.settings.pricePerProfile, inputmode: 'decimal' });
  const perPost = h('input', { class: 'input', type: 'number', min: '0.001', max: '1', step: '0.001', value: o.settings.pricePerPost, inputmode: 'decimal' });
  const error = errorLine();
  const dialog = showDialog({
    title: t('Limits and connection', 'Límites y conexión'),
    form: true,
    body: [
      h('p', { class: 'cost-line' }, o.used),
      h('button', { class: 'btn small', type: 'button', onclick: () => (dialog.close(), o.onHistory()) }, icon('history', 16), t('Spending history…', 'Historial de gasto…')),
      limits.row,
      field(t('Approximate price per profile (USD)', 'Precio aproximado por perfil (USD)'), price),
      field(t('Approximate price per tweet, list or count (USD)', 'Precio aproximado por tuit, lista o conteo (USD)'), perPost),
      h('p', { class: 'field-hint' }, priceNote(o.settings), t(' If X changes them, write the new ones here.', ' Si X los cambia, escribe aquí los nuevos.')),
      h(
        'div',
        { class: 'field' },
        h('span', { class: 'field-label' }, t('Connection with X', 'Conexión con X')),
        h(
          'div',
          { class: 'connection-row' },
          h('span', {}, o.connected ? t('Connected', 'Conectado') : t('Not connected', 'Sin conectar')),
          o.connected ? null : h('button', { class: 'btn small', type: 'button', onclick: () => (dialog.close(), o.onConnect()) }, icon('key', 16), t('Connect…', 'Conectar…')),
          o.hasKeys ? h('button', { class: 'btn small', type: 'button', onclick: () => (dialog.close(), o.onForget()) }, t('Forget the keys', 'Olvidar las claves')) : null,
        ),
      ),
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Save', 'Guardar'),
        primary: true,
        onClick: () => {
          if (!limits.check(error)) return false;
          const p = Number(price.value);
          if (!(p >= 0.001 && p <= 1)) return error.show(t('Enter a price from 0.001 to 1.', 'Escribe un precio de 0,001 a 1.'), price);
          const q = Number(perPost.value);
          if (!(q >= 0.001 && q <= 1)) return error.show(t('Enter a price from 0.001 to 1.', 'Escribe un precio de 0,001 a 1.'), perPost);
          o.onSave(cleanSettings({ perClick: Number(limits.perClick.value), capUsd: Number(limits.cap.value), pricePerProfile: p, pricePerPost: q, pricesAt: p === o.settings.pricePerProfile && q === o.settings.pricePerPost ? o.settings.pricesAt : new Date().toISOString() }));
          return;
        },
      },
    ],
    initialFocus: limits.perClick,
  });
}

/** Ask for the password of a file. `open` throws nothing: it says whether the password worked. */
export function passwordDialog(o: { title: string; message: string; skipLabel?: string; open: (password: string) => Promise<boolean> }): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false;
    const input = secretInput();
    const error = errorLine();
    showDialog({
      title: o.title,
      form: true,
      body: [h('p', {}, o.message), field(t('Password', 'Contraseña'), input), error.el],
      actions: [
        { label: o.skipLabel ?? t('Cancel', 'Cancelar') },
        {
          label: t('Unlock', 'Abrir'),
          primary: true,
          onClick: () => {
            if (!input.value) return error.show(t('Enter the password.', 'Escribe la contraseña.'), input);
            return o.open(input.value).then((r) => (r ? void (ok = true) : error.show(t('That password doesn’t open this file.', 'Esa contraseña no abre este archivo.'), input)));
          },
        },
      ],
      initialFocus: input,
      onClose: () => {
        input.value = '';
        resolve(ok);
      },
    });
  });
}

export interface SaveChoice {
  withKeys: boolean;
  encryptAll: boolean;
  password: string;
}

export function saveDialog(o: { hasKeys: boolean; save: (choice: SaveChoice) => Promise<string | null> }): void {
  const without = h('input', { type: 'radio', name: 'keys' });
  const withKeys = h('input', { type: 'radio', name: 'keys', disabled: !o.hasKeys });
  without.checked = true;
  const all = h('input', { type: 'checkbox' });
  const password = secretInput({ autocomplete: 'new-password' });
  const again = secretInput({ autocomplete: 'new-password' });
  const error = errorLine();
  const readable = notice('eye', t('The profiles and your notes can be read by anyone who opens this file.', 'Los perfiles y tus notas los puede leer cualquiera que abra este archivo.'), 'warn');
  const passwords = h(
    'div',
    {},
    field(t('Password', 'Contraseña'), password, t(`At least ${MIN_PASSWORD} characters. It isn’t saved anywhere: if you forget it, what it protects can’t be recovered.`, `Al menos ${MIN_PASSWORD} caracteres. No se guarda en ningún lado: si la olvidas, no se puede recuperar lo que protege.`)),
    field(t('Password again', 'Repite la contraseña'), again),
  );
  const update = () => {
    readable.hidden = all.checked;
    passwords.hidden = !all.checked && !withKeys.checked;
    error.clear();
  };
  for (const el of [without, withKeys, all]) el.addEventListener('change', update);
  update();
  const option = (input: HTMLInputElement, title: Child, text: string) => h('label', { class: `choice${input.disabled ? ' disabled' : ''}` }, input, h('span', {}, h('strong', {}, title), h('span', { class: 'choice-text' }, text)));
  showDialog({
    title: t('Save project', 'Guardar proyecto'),
    form: true,
    body: [
      h(
        'fieldset',
        { class: 'choices' },
        h('legend', { class: 'field-label' }, t('Your X keys', 'Tus claves de X')),
        option(without, t('Save without keys (recommended)', 'Guardar sin claves (recomendado)'), t('The only choice for a file you’ll share.', 'La única opción para un archivo que vas a compartir.')),
        option(
          withKeys,
          t('Include my keys, encrypted', 'Incluir mis claves, cifradas'),
          o.hasKeys ? t('Only for yourself: X doesn’t allow giving your keys to others, not even encrypted.', 'Solo para ti: X no permite entregar tus claves a otras personas, ni cifradas.') : t('There are no keys in this session.', 'No hay claves en esta sesión.'),
        ),
      ),
      option(all, t('Encrypt the whole file', 'Cifrar todo el archivo'), t('Profiles, connections and notes too.', 'También los perfiles, las conexiones y las notas.')),
      readable,
      passwords,
      notice('info', t('If you share it: only by hand and with specific people, never published, and they must accept X’s rules. Delete profiles that X removes.', 'Si lo compartes: solo a mano y con personas concretas, nunca publicado, y ellas deben aceptar las reglas de X. Borra los perfiles que X elimine.')),
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Save', 'Guardar'),
        primary: true,
        onClick: () => {
          error.clear();
          const needs = all.checked || withKeys.checked;
          if (needs && password.value.length < MIN_PASSWORD) return error.show(t(`Use at least ${MIN_PASSWORD} characters.`, `Usa al menos ${MIN_PASSWORD} caracteres.`), password);
          if (needs && password.value !== again.value) return error.show(t('The two passwords are different.', 'Las dos contraseñas son distintas.'), again);
          return o.save({ withKeys: withKeys.checked, encryptAll: all.checked, password: needs ? password.value : '' }).then((problem) => (problem === null ? undefined : problem ? error.show(problem) : false));
        },
      },
    ],
    onClose: () => {
      password.value = again.value = '';
    },
  });
}

/** Title and categories. */
export function projectDialog(o: { title: string; categories: Category[]; usage: (id: string) => number; addNew?: boolean; onSave: (title: string, categories: Category[]) => void }): void {
  const title = h('input', { class: 'input', type: 'text', value: o.title, maxlength: '200' });
  const rows: { id: string; name: HTMLInputElement; color: HTMLInputElement }[] = [];
  const list = h('ul', { class: 'category-editor' });
  const empty = h('p', { class: 'muted small' }, t('No categories yet. Make your own, with the name and color you want.', 'Aún no hay categorías. Crea las tuyas, con el nombre y el color que quieras.'));
  const error = errorLine();
  const addRow = (c: Category) => {
    const name = h('input', { class: 'input', type: 'text', value: c.name, 'aria-label': t('Category name', 'Nombre de la categoría'), maxlength: '60' });
    const color = h('input', { type: 'color', class: 'color-input', value: c.color, 'aria-label': t(`Color of ${c.name || 'the new category'}`, `Color de ${c.name || 'la categoría nueva'}`) });
    const row = { id: c.id, name, color };
    const li = h(
      'li',
      {},
      color,
      name,
      h('span', { class: 'category-usage', title: t('Profiles in this category', 'Perfiles en esta categoría') }, o.usage(c.id)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t(`Delete category ${c.name}`, `Eliminar la categoría ${c.name}`), title: t('Delete (its profiles stay)', 'Eliminar (sus perfiles quedan)'), onclick: () => {
        rows.splice(rows.indexOf(row), 1);
        li.remove();
        empty.hidden = rows.length > 0;
      } }, icon('trash', 16)),
    );
    rows.push(row);
    list.append(li);
    empty.hidden = true;
    return name;
  };
  o.categories.forEach(addRow);
  const addNew = () => {
    const used = new Set(rows.map((r) => r.color.value.toLowerCase()));
    return addRow({ id: newId(), name: '', color: CATEGORY_PALETTE.find((c) => !used.has(c)) ?? CATEGORY_PALETTE[rows.length % CATEGORY_PALETTE.length] });
  };
  const first = o.addNew ? addNew() : title;
  showDialog({
    title: t('Project settings', 'Ajustes del proyecto'),
    form: true,
    body: [
      field(t('Title', 'Título'), title),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('Categories', 'Categorías')), empty, list, h('button', { class: 'btn small', type: 'button', onclick: () => addNew().focus() }, icon('plus', 16), t('Add category', 'Agregar categoría'))),
      error.el,
    ],
    actions: [
      { label: t('Cancel', 'Cancelar') },
      {
        label: t('Save', 'Guardar'),
        primary: true,
        onClick: () => {
          const seen = new Set<string>();
          for (const r of rows) {
            const value = r.name.value.trim();
            if (!value) return error.show(t('Give the category a name, or delete it.', 'Ponle un nombre a la categoría, o elimínala.'), r.name);
            if (seen.has(value.toLowerCase())) return error.show(t('Two categories have this name.', 'Hay dos categorías con este nombre.'), r.name);
            seen.add(value.toLowerCase());
          }
          o.onSave(title.value.trim(), rows.map((r) => ({ id: r.id, name: r.name.value.trim(), color: r.color.value.toLowerCase() })));
          return;
        },
      },
    ],
    initialFocus: first,
  });
}

/** What the example is, and what to try in it. */
export function exampleDialog(): void {
  const li = (name: string, text: string) => h('li', {}, h('strong', {}, name), ' ', text);
  showDialog({
    title: t('A very silly example', 'Un ejemplo muy absurdo'),
    body: [
      h('p', {}, t('Climate influencers that don’t exist: a penguin with 4,000 paper fans, a cloud that hates getting wet, and their followers. Every button works, but nothing is asked to X and nothing is charged.', 'Influencers del clima que no existen: un pingüino con 4.000 abanicos, una nube que odia mojarse y sus seguidores. Todos los botones funcionan, pero no se consulta nada a X ni se cobra nada.')),
      h('h3', { class: 'section-label' }, t('Some things to try', 'Algunas cosas para probar')),
      h(
        'ul',
        { class: 'about-points' },
        li(t('Followers and Following,', 'Seguidores y Seguidos,'), t('above the map, show each side of the one in the middle.', 'arriba del mapa, muestran cada lado del que está en el centro.')),
        li(t('The glowing ones', 'Los que brillan'), t('are suggestions: open one to read why.', 'son sugerencias: abre uno para leer por qué.')),
        li(t('Highlighted', 'Destacados'), t('has a polar bear who is loose. Open him, get his followers, and see who joins him to the penguin.', 'tiene un oso polar suelto. Ábrelo, trae sus seguidores y mira quién lo une con el pingüino.')),
        li(t('The @names in a biography', 'Los @nombres de una biografía'), t('take you there, or offer to add them.', 'te llevan a esa cuenta, o te ofrecen agregarla.')),
        li(t('Reposts…', 'Reposts…'), t('shows who reposted something, in a view of its own.', 'muestra quiénes repostearon algo, en su propia vista.')),
        li(t('Patterns', 'Patrones'), t('puts the same people in other ways. Look for the fourteen unique snowflakes.', 'pone a los mismos de otras formas. Busca a los catorce copos únicos.')),
      ),
    ],
    actions: [{ label: t('Look around', 'Explorar'), primary: true }],
  });
}

export function aboutDialog(): void {
  const li = (text: string) => h('li', {}, text);
  showDialog({
    title: t('About SnakeHeads', 'Acerca de SnakeHeads'),
    className: 'modal-about',
    body: [
      h('div', { class: 'about-head' }, logo(40), h('div', {}, h('strong', {}, `SnakeHeads ${__APP_VERSION__}`), h('p', { class: 'muted' }, t('Look at the connections between X profiles by hand.', 'Mira a mano las conexiones entre perfiles de X.')))),
      notice(
        'info',
        h(
          'span',
          {},
          h('strong', {}, t('How you use it is your responsibility.', 'El uso que le des es tu responsabilidad.')),
          ' ',
          t('What for, how and when is up to you, not to its creator, who takes no part in it and doesn’t see what you look up.', 'Para qué, cómo y cuándo lo decides tú, no su creadora, que no participa ni ve lo que consultas.'),
        ),
        'warn',
      ),
      peopleNotice(),
      h(
        'ul',
        { class: 'about-points' },
        li(t('It only shows. It gives no scores and never says who is a bot: that judgement is yours.', 'Solo muestra. No pone puntajes ni dice quién es un bot: ese juicio es tuyo.')),
        li(t('It only reads. It never posts, follows, blocks, reports or writes to anyone.', 'Solo lee. No publica, no sigue, no bloquea, no reporta y no le escribe a nadie.')),
        li(t('Every request to the X API comes from one of your clicks. Profile pictures load from X’s picture servers when they’re shown; you can turn them off next to the zoom.', 'Cada consulta a la API de X sale de un clic tuyo. Las fotos se cargan de los servidores de imágenes de X al mostrarse; puedes apagarlas junto al zoom.')),
        li(t('Your project lives in memory until you save it. This browser only remembers the language and the theme.', 'Tu proyecto vive en memoria hasta que lo guardas. Este navegador solo recuerda el idioma y el tema.')),
        li(t('X asks you to delete what is deleted on X, and to keep what you save up to date.', 'X pide borrar lo que se borra en X y mantener al día lo que guardas.')),
      ),
      h(
        'p',
        { class: 'about-links' },
        h('a', { href: 'https://docs.x.com/developer-terms/policy', target: '_blank', rel: 'noopener noreferrer' }, t('X developer policy', 'Política para desarrolladores de X')),
        h('a', { href: '/THIRD_PARTY_LICENSES.txt', target: '_blank' }, t('Open-source licenses', 'Licencias de código abierto')),
      ),
      h('p', { class: 'muted small' }, t('Not made by or associated with X. Offered as is, without warranty.', 'No es un producto de X ni está asociado con X. Se ofrece tal como está, sin garantías.')),
    ],
  });
}
