import type { Settings } from '../data/model';
import { t } from '../i18n';
import { showDialog } from './dialogs';
import { h } from './dom';
import { formatNumber, formatUsd } from './format';
import { icon, type IconName } from './icons';
import { priceNote } from './prices';

/** What each request brings and how to spend less. `suggested` opens those to review, if there are any. */
export function tipsDialog(settings: Settings, suggested: { count: number; open: () => void } | null): void {
  const { pricePerProfile, pricePerPost } = settings;
  const people = (n: number) => formatUsd(n * pricePerProfile);
  const tip = (title: string, text: string) => h('li', {}, h('strong', {}, title), ' ', text);
  const group = (name: IconName, title: string, open: boolean, ...items: HTMLElement[]) => h('details', { class: 'tips-group', open }, h('summary', {}, icon(name, 18), h('span', {}, title), icon('expandMore', 18)), h('ul', {}, ...items));
  const buys = (n: string, what: string) => h('li', {}, h('b', {}, n), h('span', {}, what));
  const dialog = showDialog({
    title: t('Tips', 'Consejos'),
    className: 'tips-dialog',
    body: [
      group(
        'check',
        t('What brings more per request', 'Qué rinde más por consulta'),
        true,
        tip(t('Accounts that join two of your profiles.', 'Cuentas que unen a dos de tus perfiles.'), t('One request can connect separate parts of the map.', 'Una sola consulta puede conectar partes separadas del mapa.')),
        tip(t('Short lists.', 'Listas cortas.'), t(`The 200 followers of an account cost about ${people(200)}, and the list is complete.`, `Los 200 seguidores de una cuenta cuestan cerca de ${people(200)}, y la lista queda completa.`)),
        tip(t('The accounts it follows, when they are fewer.', 'Los seguidos, cuando son menos que los seguidores.'), t('Both lists draw connections; each one is requested and paid apart.', 'Las dos listas dibujan conexiones; cada una se consulta y se paga aparte.')),
        tip(t('Accounts that appear in several interactions.', 'Cuentas que aparecen en varias interacciones.'), t('“Patterns → Posts → Interactions” orders them by how many profiles they share.', '“Patrones → Publicaciones → Interacciones” las ordena por cuántos perfiles las tienen en común.')),
      ),
      group(
        'info',
        t('When a request brings little', 'Cuándo una consulta trae poco'),
        false,
        tip(t('Very long lists.', 'Listas muy largas.'), t(`The 100,000 followers of an account would cost about ${people(100_000)}; a page of 20 is a small part of the total.`, `Los 100.000 seguidores de una cuenta costarían cerca de ${people(100_000)}; una página de 20 es una parte pequeña del total.`)),
        tip(t('Private accounts.', 'Cuentas privadas.'), t('The API doesn’t return their followers or tweets.', 'La API no devuelve sus seguidores ni sus tuits.')),
        tip(t('Accounts with few followers or posts.', 'Cuentas con pocos seguidores o publicaciones.'), t('Opening their page on X is free and shows how much there is.', 'Abrir su página en X es gratis y muestra cuánto hay.')),
        tip(t('Recent searches.', 'Búsquedas recientes.'), t('Tweets per hour, answers and topics cover the last 7 days.', 'Los tuits por hora, las respuestas y los temas cubren los últimos 7 días.')),
      ),
      group(
        'history',
        t('How to make your budget last', 'Cómo rendir tu presupuesto'),
        false,
        tip(t('First, what is free.', 'Primero, lo gratis.'), t('Patterns, lists, filters and “Open on X” cost nothing.', 'Patrones, listas, filtros y “Abrir en X” no cuestan nada.')),
        tip(t('Then, the cheapest.', 'Después, lo más barato.'), t(`Tweets per hour, or how much a hashtag is used: about ${formatUsd(pricePerPost)} each.`, `Los tuits por hora, o cuánto se usa un hashtag: cerca de ${formatUsd(pricePerPost)} cada uno.`)),
        tip(t('Go 20 at a time.', 'Ve de 20 en 20.'), t('Each new request goes on where the last one stopped.', 'Cada consulta nueva sigue donde quedó la anterior.')),
        tip(t('Reuse the same project, and save after each request.', 'Usa el mismo proyecto y guarda después de cada consulta.'), t('What you don’t save, you pay for again. Each file only knows its own.', 'Lo que no guardas, lo pagas otra vez. Cada archivo solo conoce lo suyo.')),
        tip(t('Ask for “only what is new”.', 'Pide “solo lo nuevo”.'), t('Each panel shows the date of the data you already have.', 'Cada panel muestra la fecha de los datos que ya tienes.')),
        tip(t('Put a limit in two places:', 'Pon un tope en dos lugares:'), t('the session cap here, and the Spending limit on X.', 'el de la sesión aquí, y el Spending limit en X.')),
      ),
      h(
        'section',
        { class: 'tips-buys' },
        h('h3', {}, t(`With ${formatUsd(1)} you can get about…`, `Con ${formatUsd(1)} puedes traer cerca de…`)),
        h(
          'ul',
          {},
          buys(formatNumber(Math.floor(1 / pricePerProfile + 1e-9)), t('profiles or followers', 'perfiles o seguidores')),
          buys(formatNumber(Math.floor(1 / pricePerPost + 1e-9)), t('tweets of an account', 'tuits de una cuenta')),
          buys(formatNumber(Math.floor(1 / pricePerPost + 1e-9)), t('accounts, to see at what hours they post', 'cuentas, para ver a qué horas publican')),
        ),
        priceNote(settings),
      ),
      suggested?.count ? h('button', { class: 'btn', type: 'button', onclick: () => (dialog.close(), suggested.open()) }, icon('star', 16), t(`See the ${suggested.count} to review in this project, free`, `Ver los ${suggested.count} por revisar de este proyecto, gratis`)) : null,
    ],
  });
  // It's long: it opens at the beginning.
  for (const el of [dialog, ...dialog.children]) el.scrollTop = 0;
}
