import { traitsOf } from '../data/insights';
import type { Profile } from '../data/model';
import { foldText } from '../data/project';
import { t } from '../i18n';
import { showDialog } from './dialogs';
import { h } from './dom';
import { formatNumber } from './format';
import { face, traitName } from './people';

/** Where the person left the list, to go on from there after looking at someone. */
export interface QuietState {
  search: string;
  scroll: number;
}

/** Those the map leaves out, to browse them. */
export function quietDialog(profiles: Profile[], photos: boolean, state: QuietState, onSelect: (id: string) => void): void {
  const list = h('ul', { class: 'quiet-list' });
  const count = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const search = h('input', { class: 'input', type: 'search', placeholder: t('Name, username or biography', 'Nombre, usuario o biografía'), 'aria-label': t('Search among the hidden ones', 'Buscar entre los ocultos') });
  search.value = state.search;
  const draw = () => {
    const text = foldText(search.value.trim());
    const found = profiles.filter((p) => foldText(`${p.name} @${p.username} ${p.bio}`).includes(text));
    count.textContent = found.length === profiles.length ? t(`${found.length} profiles`, `${found.length} perfiles`) : t(`${found.length} of ${profiles.length}`, `${found.length} de ${profiles.length}`);
    list.replaceChildren(
      ...found.map((p) =>
        h('li', {}, h('button', { type: 'button', 'data-id': p.id, onclick: () => {
          state.scroll = list.scrollTop;
          dialog.close();
          onSelect(p.id);
        } },
          face(p, photos),
          h('span', { class: 'quiet-who' }, h('strong', {}, p.name), h('span', { class: 'muted' }, `@${p.username}`), h('span', { class: 'quiet-bio' }, p.bio.trim() || traitsOf(p).map(traitName).join(' · '))),
          h('span', { class: 'quiet-numbers muted' }, h('span', {}, t(`${formatNumber(p.followers)} followers`, `${formatNumber(p.followers)} seguidores`)), h('span', {}, t(`${formatNumber(p.following)} following`, `${formatNumber(p.following)} seguidos`)), h('span', {}, t(`${formatNumber(p.posts)} posts`, `${formatNumber(p.posts)} publicaciones`))),
        )),
      ),
    );
  };
  search.addEventListener('input', () => {
    state.search = search.value;
    state.scroll = list.scrollTop = 0;
    draw();
  });
  draw();
  const dialog = showDialog({
    title: t('Hidden from the map', 'Ocultos en el mapa'),
    className: 'quiet-dialog',
    initialFocus: search,
    body: [h('p', { class: 'muted small' }, t('Nothing about them stands out so far. Press one to open it: you already have it, so it costs nothing.', 'Por ahora no tienen nada que llame la atención. Pulsa uno para abrirlo: ya lo tienes, así que no cuesta nada.')), h('div', { class: 'place-tools' }, search, count), list],
  });
  list.scrollTop = state.scroll;
}
