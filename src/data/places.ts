import type { Profile } from './model';
import { foldText } from './project';

export interface Place {
  /** As one of them wrote it, or the country's name. */
  name: string;
  ids: string[];
}
export interface Places {
  places: Place[];
  /** They left it empty. */
  blank: string[];
  /** They came before the app kept it. */
  unknown: string[];
}

const ALIASES: Record<string, string> = { usa: 'US', us: 'US', 'u.s.a': 'US', 'u.s': 'US', eeuu: 'US', 'ee.uu': 'US', 'ee. uu': 'US', 'estados unidos de america': 'US', 'united states of america': 'US', uk: 'GB', england: 'GB', inglaterra: 'GB', 'republica dominicana': 'DO' };

/** Names of countries in both languages, so "Brasil", "Brazil" and its flag count together. */
let countries: Map<string, string> | null = null;
function countryCode(text: string): string | undefined {
  if (!countries) {
    countries = new Map(Object.entries(ALIASES));
    for (const lang of ['en', 'es']) {
      const names = new Intl.DisplayNames([lang], { type: 'region' });
      for (let i = 0; i < 676; i++) {
        const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
        const key = foldText(names.of(code) ?? code);
        if (key !== foldText(code) && !countries.has(key)) countries.set(key, code);
      }
    }
  }
  return countries.get(text);
}

const FLAG = /[\u{1F1E6}-\u{1F1FF}]{2}/gu;
const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** Without emojis nor punctuation around it. */
const bare = (text: string): string => tidy(text.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, ' ')).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** "Bogotá, Colombia 🇨🇴" is in Bogotá and in Colombia. */
function partsOf(text: string, lang: string): string[] {
  const names = new Intl.DisplayNames([lang], { type: 'region' });
  const country = (code: string) => names.of(code) ?? code;
  const flags = [...text.matchAll(FLAG)].map(([f]) => country([...f].map((c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65)).join('')));
  const words = text.split(/[,/|•·;\n]|\s[-–—]\s/u).map(bare).filter(Boolean).map((x) => {
    const code = countryCode(foldText(x));
    return code ? country(code) : x;
  });
  const all = [...words, ...flags];
  return all.length ? all : [tidy(text)];
}

/**
 * Where profiles say they are, most repeated first. It is what each one wrote:
 * it can be false or a joke. `parts`: each place in it apart, so one profile can be in several.
 */
export function placesOf(profiles: Profile[], parts: boolean, lang: string): Places {
  const found = new Map<string, Place>();
  const blank: string[] = [];
  const unknown: string[] = [];
  for (const p of profiles) {
    if (!p.extra) {
      unknown.push(p.id);
      continue;
    }
    const text = tidy(p.extra.location);
    if (!text) {
      blank.push(p.id);
      continue;
    }
    for (const name of parts ? partsOf(text, lang) : [text]) {
      const key = foldText(name);
      const place = found.get(key) ?? { name, ids: [] };
      if (!place.ids.includes(p.id)) place.ids.push(p.id);
      found.set(key, place);
    }
  }
  return { places: [...found.values()].sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name)), blank, unknown };
}
