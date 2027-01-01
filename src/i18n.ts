export type Lang = 'en' | 'es';
const KEY = 'snakeheads.lang';

function load(): Lang {
  try {
    return localStorage.getItem(KEY) === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}

let lang: Lang = load();

export const getLang = (): Lang => lang;

export function setLang(next: Lang): void {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Blocked storage: the choice lasts until the page is reloaded.
  }
}

/** Every text sits next to its translation: t('English', 'Español'). */
export function t(en: string, es: string): string {
  return lang === 'es' ? es : en;
}
