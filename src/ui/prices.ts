import { ownPrices, PRICES_CHECKED, PRICES_URL, type Settings } from '../data/model';
import { t } from '../i18n';
import { h } from './dom';
import { formatDate } from './format';

/** How old the prices are and where X shows today's. It goes wherever a cost is shown. */
export function priceNote(settings: Settings): HTMLElement {
  const at = settings.pricesAt && formatDate(settings.pricesAt);
  // At noon, so it's the same day everywhere.
  const checked = formatDate(`${PRICES_CHECKED}T12:00:00`);
  const text = !ownPrices(settings) ? t(`X’s prices as of ${checked}.`, `Precios de X revisados el ${checked}.`) : at ? t(`Prices you entered on ${at}.`, `Precios que escribiste tú el ${at}.`) : t('Prices you entered.', 'Precios que escribiste tú.');
  return h('span', { class: 'price-note' }, text, ' ', h('a', { href: PRICES_URL, target: '_blank', rel: 'noopener noreferrer' }, t('See today’s on X', 'Ver los de hoy en X')));
}
