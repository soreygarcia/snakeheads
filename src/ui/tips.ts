import type { Settings } from '../data/model';
import { t } from '../i18n';
import { showDialog } from './dialogs';
import { h } from './dom';
import { formatNumber, formatUsd } from './format';
import { icon, type IconName } from './icons';
import { priceNote } from './prices';

/** Who is worth asking about, who isn't, and how to spend less. `suggested` opens the ones to look at, if there are any. */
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
        t('Who is worth asking about', 'A quiénes sí consultar'),
        true,
        tip(t('Those who join two of your profiles.', 'Quienes unen a dos de tus perfiles.'), t('They explain the most with a single request.', 'Son los que más explican con una sola consulta.')),
        tip(t('Accounts with few followers.', 'Cuentas con pocos seguidores.'), t(`With 200, you see them all for about ${people(200)}.`, `Si tiene 200, los ves todos por cerca de ${people(200)}.`)),
        tip(t('Accounts that several of them repost, answer or mention.', 'Cuentas que varios repostean, responden o mencionan.'), t('They are usually what the group has in common.', 'Suelen ser lo que el grupo tiene en común.')),
        tip(t('Those the app suggests, if the reason convinces you.', 'Las que la app sugiere, si la razón te convence.'), t('It always says why.', 'Siempre dice por qué.')),
        tip(t('Who it follows, when it follows few.', 'A quién sigue, cuando sigue a pocos.'), t('Following is a choice: it often says more than its followers.', 'Seguir es una decisión: suele decir más que sus seguidores.')),
      ),
      group(
        'close',
        t('Who not to ask about', 'A quiénes no consultar'),
        false,
        tip(t('Followers of huge accounts.', 'Seguidores de cuentas enormes.'), t(`All those of an account with 100,000 would cost about ${people(100_000)}, and 20 of them don’t represent the rest.`, `Todos los de una cuenta con 100.000 costarían cerca de ${people(100_000)}, y 20 de ellos no representan al resto.`)),
        tip(t('Private accounts.', 'Cuentas privadas.'), t('X doesn’t share their followers or tweets.', 'X no comparte sus seguidores ni sus tuits.')),
        tip(t('News media, brands and celebrities, just because many follow them.', 'Medios, marcas y famosos, solo porque muchos los siguen.'), t('Having them in common says very little.', 'Tenerlos en común dice muy poco.')),
        tip(t('Accounts with almost no followers or activity.', 'Cuentas casi sin seguidores ni actividad.'), t('There is little to look at. Open them on X first: it’s free.', 'Hay poco que mirar. Ábrelas primero en X: es gratis.')),
        tip(t('Private people who have nothing to do with your question, or minors.', 'Personas particulares que no tienen que ver con tu pregunta, o menores de edad.'), t('Not everything that can be looked up should be.', 'No todo lo que se puede consultar se debe consultar.')),
      ),
      group(
        'history',
        t('How to make your budget last', 'Cómo rendir tu presupuesto'),
        false,
        tip(t('Start with a question.', 'Empieza con una pregunta.'), t('If you don’t know what the answer would change, don’t ask for it yet.', 'Si no sabes qué cambiaría la respuesta, no la pidas todavía.')),
        tip(t('First, what is free.', 'Primero, lo gratis.'), t('Patterns, lists, filters and “Open on X” cost nothing.', 'Patrones, listas, filtros y “Abrir en X” no cuestan nada.')),
        tip(t('Then, the cheapest.', 'Después, lo más barato.'), t(`Tweets per hour, or how much a hashtag is used: about ${formatUsd(pricePerPost)} each.`, `Los tuits por hora, o cuánto se usa un hashtag: cerca de ${formatUsd(pricePerPost)} cada uno.`)),
        tip(t('Go 20 at a time.', 'Ve de 20 en 20.'), t('Look at what came before asking for more: it goes on where it was.', 'Mira lo que llegó antes de pedir más: sigue donde quedó.')),
        tip(t('Reuse the same project, and save after each request.', 'Usa el mismo proyecto y guarda después de cada consulta.'), t('What you don’t save, you pay for again. Each file only knows its own.', 'Lo que no guardas, lo pagas otra vez. Cada archivo solo conoce lo suyo.')),
        tip(t('Ask for “only what is new”.', 'Pide “solo lo nuevo”.'), t('And look at the date you already have before updating someone.', 'Y mira la fecha que ya tienes antes de actualizar a alguien.')),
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
      suggested?.count ? h('button', { class: 'btn', type: 'button', onclick: () => (dialog.close(), suggested.open()) }, icon('star', 16), t(`See the ${suggested.count} suggested in this project, free`, `Ver los ${suggested.count} sugeridos de este proyecto, gratis`)) : null,
      h('p', { class: 'muted small' }, t('They are ideas for spending less, not rules. A coincidence isn’t proof.', 'Son ideas para gastar menos, no reglas. Una coincidencia no es una prueba.')),
    ],
  });
  // It's long: it opens at the beginning.
  for (const el of [dialog, ...dialog.children]) el.scrollTop = 0;
}
