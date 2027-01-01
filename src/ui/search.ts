import type { Category, Profile } from '../data/model';
import { foldText, searchProfiles } from '../data/project';
import { t } from '../i18n';
import { swatch } from './details';
import { h } from './dom';
import { icon } from './icons';

export interface SearchSource {
  profiles(): Profile[];
  /** Recently focused, most recent first. */
  recent(): Profile[];
  categoriesOf(p: Profile): Category[];
}

/** Command-palette search over the profiles already in the project. It never asks X. */
export class SearchPalette {
  private readonly dialog: HTMLDialogElement;
  private readonly input: HTMLInputElement;
  private readonly list: HTMLUListElement;
  private readonly hint: HTMLElement;
  private results: Profile[] = [];
  private active = 0;

  constructor(private readonly source: SearchSource, private readonly onPick: (id: string) => void, parent: HTMLElement) {
    const label = t('Search the profiles in this project', 'Buscar en los perfiles de este proyecto');
    this.input = h('input', { type: 'text', class: 'palette-input', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-autocomplete': 'list', 'aria-label': label, placeholder: label, autocomplete: 'off', spellcheck: 'false' });
    this.list = h('ul', { class: 'palette-list', role: 'listbox', id: 'palette-list', 'aria-label': t('Results', 'Resultados') });
    this.hint = h('p', { class: 'palette-hint' });
    this.dialog = h('dialog', { class: 'palette', 'aria-label': label }, h('div', { class: 'palette-box' }, h('div', { class: 'palette-input-row' }, icon('search', 18), this.input, h('kbd', {}, 'Esc')), this.list, this.hint));
    parent.append(this.dialog);
    this.input.addEventListener('input', () => this.update());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
  }

  open(): void {
    if (this.dialog.open) return;
    this.input.value = '';
    this.update();
    this.dialog.showModal();
    this.input.focus();
  }

  private update(): void {
    const query = this.input.value;
    this.results = query.trim() ? searchProfiles(this.source.profiles(), query) : this.source.recent().slice(0, 8);
    this.hint.textContent = this.results.length ? '' : t('No profile in this project matches.', 'Ningún perfil de este proyecto coincide.');
    this.list.hidden = !this.results.length;
    this.active = 0;
    const items: HTMLElement[] = this.results.map((p, i) => {
      const own = this.source.categoriesOf(p);
      const detail = (p.notes && foldText(p.notes).includes(foldText(query.trim())) && query.trim() ? p.notes : p.bio).replace(/\s+/g, ' ').slice(0, 110);
      return h(
        'li',
        { role: 'option', id: `palette-opt-${i}`, class: 'palette-option', onclick: () => this.pick(i), onpointermove: () => this.setActive(i) },
        h('span', { class: 'option-name' }, ...own.map((c) => swatch(c.color)), h('span', { class: 'option-label' }, ...mark(`@${p.username}`, query)), h('span', { class: 'option-category' }, ...mark(p.name, query))),
        detail ? h('span', { class: 'option-desc' }, detail) : null,
      );
    });
    if (!query.trim() && items.length) items.unshift(h('li', { class: 'palette-group', role: 'presentation' }, t('Recent', 'Recientes')));
    this.list.replaceChildren(...items);
    this.sync();
  }

  private setActive(i: number): void {
    if (i === this.active) return;
    this.active = i;
    this.sync();
  }

  private sync(): void {
    const options = this.list.querySelectorAll<HTMLElement>('[role="option"]');
    options.forEach((el, i) => el.setAttribute('aria-selected', String(i === this.active)));
    const current = options[this.active];
    if (current) {
      this.input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else this.input.removeAttribute('aria-activedescendant');
  }

  private onKey(e: KeyboardEvent): void {
    const n = this.results.length;
    if (!n || !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Enter') this.pick(this.active);
    else this.setActive((this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
  }

  private pick(i: number): void {
    const p = this.results[i];
    this.dialog.close();
    if (p) this.onPick(p.id);
  }
}

/** Wrap the first match of `query` in <mark>. */
function mark(text: string, query: string): (string | HTMLElement)[] {
  const q = foldText(query.trim());
  const folded = foldText(text);
  const at = q ? folded.indexOf(q) : -1;
  if (at < 0 || folded.length !== text.length) return [text];
  return [text.slice(0, at), h('mark', {}, text.slice(at, at + q.length)), text.slice(at + q.length)];
}
