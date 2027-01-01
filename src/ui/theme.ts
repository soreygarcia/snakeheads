import { h } from './dom';
import { t } from '../i18n';
import { icon, type IconName } from './icons';

export type ThemeMode = 'system' | 'light' | 'dark';

const ORDER: ThemeMode[] = ['system', 'light', 'dark'];
const label = (m: ThemeMode) => (m === 'system' ? t('System', 'Sistema') : m === 'light' ? t('Light', 'Claro') : t('Dark', 'Oscuro'));
const KEY = 'snakeheads.theme';

export function savedTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

function saveTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Blocked storage: the choice lasts until the page is reloaded.
  }
}

const ICON: Record<ThemeMode, IconName> = { system: 'system', light: 'sun', dark: 'moon' };

/** Applies a theme to the viewer's root. "system" follows prefers-color-scheme. */
export function applyTheme(root: HTMLElement, mode: ThemeMode): void {
  if (mode === 'system') delete root.dataset.theme;
  else root.dataset.theme = mode;
}

export interface ThemeToggle {
  el: HTMLButtonElement;
  /** Switch to `mode` (e.g. when the host page's theme changes). */
  set(mode: ThemeMode): void;
}

/** A button that cycles System → Light → Dark. */
export function createThemeToggle(root: HTMLElement, initial: ThemeMode = 'system'): ThemeToggle {
  let mode: ThemeMode = initial;
  const button = h('button', { class: 'icon-btn', type: 'button' });

  const update = () => {
    const next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
    button.replaceChildren(icon(ICON[mode]));
    const text = t(`Theme: ${label(mode)}. Switch to ${label(next)}.`, `Tema: ${label(mode)}. Cambiar a ${label(next)}.`);
    button.setAttribute('aria-label', text);
    button.title = text;
  };
  const set = (next: ThemeMode) => {
    mode = next;
    applyTheme(root, mode);
    saveTheme(mode);
    update();
  };

  button.addEventListener('click', () => set(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]));
  set(mode);
  return { el: button, set };
}
