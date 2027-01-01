import { h } from './dom';
import { t } from '../i18n';
import { icon } from './icons';

export interface History {
  entries: string[];
  index: number;
}

export interface NavCallbacks {
  onBack(): void;
  onForward(): void;
  onJump(index: number): void;
}

const CRUMBS = 5;

/** Back / forward buttons plus a breadcrumb trail of recent focus nodes. */
export class NavBar {
  readonly el: HTMLElement;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;
  private readonly trail: HTMLOListElement;

  constructor(callbacks: NavCallbacks) {
    this.back = h(
      'button',
      { class: 'icon-btn', type: 'button', 'aria-label': t('Back', 'Atrás'), title: t('Back (Alt+←)', 'Atrás (Alt+←)'), onclick: callbacks.onBack },
      icon('back'),
    );
    this.forward = h(
      'button',
      { class: 'icon-btn', type: 'button', 'aria-label': t('Forward', 'Adelante'), title: t('Forward (Alt+→)', 'Adelante (Alt+→)'), onclick: callbacks.onForward },
      icon('forward'),
    );
    this.trail = h('ol', { class: 'crumbs' });
    this.trail.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-index]');
      if (btn) callbacks.onJump(Number(btn.dataset.index));
    });
    this.el = h(
      'nav',
      { class: 'navbar floating', 'aria-label': t('Navigation history', 'Historial') },
      h('div', { class: 'nav-buttons' }, this.back, this.forward),
      this.trail,
    );
  }

  update(history: History, nameOf: (id: string) => string | undefined): void {
    this.back.disabled = history.index <= 0;
    this.forward.disabled = history.index >= history.entries.length - 1;
    const start = Math.max(0, history.index - CRUMBS + 1);
    const items: HTMLElement[] = [];
    if (start > 0) items.push(h('li', { class: 'crumb-more', 'aria-hidden': 'true' }, '…'));
    for (let i = start; i <= history.index; i++) {
      const name = nameOf(history.entries[i]) ?? t('Removed profile', 'Perfil eliminado');
      const current = i === history.index;
      items.push(
        h(
          'li',
          {},
          current
            ? h('span', { class: 'crumb current', 'aria-current': 'location', title: name }, name)
            : h('button', { class: 'crumb', type: 'button', 'data-index': i, title: name }, name),
        ),
      );
    }
    this.trail.replaceChildren(...items);
  }
}
