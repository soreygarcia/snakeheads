import type { Follow, Profile } from './model';
import { ageDays, relationOf } from './patterns';
import { foldText } from './project';
import { endsInDigits, hasDefaultPhoto, sharedGroups, type Shared } from './shared';

export type TraitId = 'no-bio' | 'no-photo' | 'no-banner' | 'digits' | 'follows-more';
export const TRAITS: TraitId[] = ['no-bio', 'no-photo', 'no-banner', 'digits', 'follows-more'];

const TESTS: Record<TraitId, (p: Profile) => boolean> = {
  'no-bio': (p) => !p.bio.trim(),
  'no-photo': hasDefaultPhoto,
  // Not known for those that came before the app kept it.
  'no-banner': (p) => !!p.extra && !p.extra.banner,
  digits: endsInDigits,
  'follows-more': (p) => relationOf(p) === 'far-more',
};
export const traitsOf = (p: Profile): TraitId[] => TRAITS.filter((id) => TESTS[id](p));

export interface Combo {
  traits: TraitId[];
  ids: string[];
}
/** Which traits come together, from most of them to fewest. Those with none are left out. */
export function traitCombos(profiles: Profile[]): Combo[] {
  const found = new Map<string, Combo>();
  for (const p of profiles) {
    const traits = traitsOf(p);
    if (!traits.length) continue;
    const combo = found.get(traits.join()) ?? { traits, ids: [] };
    combo.ids.push(p.id);
    found.set(traits.join(), combo);
  }
  return [...found.values()].sort((a, b) => b.traits.length - a.traits.length || b.ids.length - a.ids.length);
}

export type RateId = 'new' | TraitId;
export const RATES: RateId[] = ['new', ...TRAITS];
/** Fewer followers than this say too little to compare. */
export const GROUP_FROM = 5;
export interface GroupRow {
  id: string;
  name: string;
  count: number;
  /** Who has each thing, out of those where it's known. */
  rates: Record<RateId, { ids: string[]; of: number }>;
}
/** The followers brought for each account, side by side. */
export function compareGroups(profiles: Profile[], follows: Follow[], groups: { id: string; name: string }[]): GroupRow[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return groups.flatMap(({ id, name }) => {
    const people = follows.filter((f) => f.target === id).flatMap((f) => byId.get(f.source) ?? []);
    if (people.length < GROUP_FROM) return [];
    const rate = (r: RateId) => {
      const known = people.filter((p) => (r === 'new' ? ageDays(p) !== null : r === 'no-banner' ? !!p.extra : r === 'follows-more' ? relationOf(p) !== null : true));
      return { ids: known.filter((p) => (r === 'new' ? ageDays(p)! < 365 : TESTS[r](p))).map((p) => p.id), of: known.length };
    };
    return [{ id, name, count: people.length, rates: Object.fromEntries(RATES.map((r) => [r, rate(r)])) as GroupRow['rates'] }];
  });
}

/** Followers of an account in the order X gave them. Those noted by hand, or known only because of who they follow, have no place in it. */
export function arrivals(profiles: Profile[], follows: Follow[], target: string): Profile[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return follows.filter((f) => f.target === target && !f.manual && !f.via).flatMap((f) => byId.get(f.source) ?? []);
}

export interface Word {
  name: string;
  ids: string[];
}
const STOP = new Set(
  ('the and for with you your are this that from all not but has have was our can its his her who what when they will just about ' +
    'los las una uno unos unas del con por para que como mas mis sus nos muy son soy ser sin sobre todo toda todos todas pero cuando donde este esta esto estos estas tiene hay eres porque entre desde hasta tambien ' +
    'dos nao uma com por dos das meu minha você voce seu sua mais ' +
    'http https www com').split(' '),
);
const EMOJI = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}(?:\uFE0F|[\u{1F3FB}-\u{1F3FF}]|\u200D\p{Extended_Pictographic})*/gu;

/** Words or emojis that two or more profiles use in their name or biography. */
export function commonWords(profiles: Profile[], emojis: boolean): Word[] {
  const found = new Map<string, Word>();
  for (const p of profiles) {
    const text = emojis ? `${p.name} ${p.bio}` : p.bio.replace(/https?:\/\/\S+|\b[\w-]+\.(?:com|co|net|org)\S*|@\w+/gi, ' ');
    const list = emojis ? (text.match(EMOJI) ?? []).filter((x) => !/^[©®™]/u.test(x)).map((x) => x.replace(/\uFE0F/g, '')) : (text.match(/[\p{L}\p{N}]{3,}/gu) ?? []);
    for (const name of list) {
      const key = emojis ? name : foldText(name);
      if (!emojis && (STOP.has(key) || /^\d+$/.test(key))) continue;
      const word = found.get(key) ?? { name: emojis ? name : name.toLowerCase(), ids: [] };
      if (word.ids.at(-1) !== p.id) word.ids.push(p.id);
      found.set(key, word);
    }
  }
  return [...found.values()].filter((w) => w.ids.length > 1).sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name));
}

export const ALIKE_MOST = 40;
/** What joins profiles that don't follow each other: the same link, biography, name, mention, location or day. */
export function alikeHubs(profiles: Profile[]): { hubs: Shared[]; left: number } {
  const kinds: Shared['kind'][] = ['link', 'bio', 'name', 'tag', 'day', 'location'];
  const all = sharedGroups(profiles)
    .filter((g) => kinds.includes(g.kind) && (g.kind !== 'day' || g.ids.length > 2))
    // The most telling first, in case they don't all fit.
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || b.ids.length - a.ids.length);
  return { hubs: all.slice(0, ALIKE_MOST), left: Math.max(0, all.length - ALIKE_MOST) };
}

/** The shortest ways that join some profiles to each other, as pairs. With many, only the ways to the first. */
export function waysBetween(ids: string[], path: (a: string, b: string) => string[] | null): [string, string][] {
  const pairs = new Map<string, [string, string]>();
  const add = (a: string, b: string) => {
    const way = path(a, b) ?? [];
    for (let i = 1; i < way.length; i++) {
      const [x, y] = [way[i - 1], way[i]].sort();
      pairs.set(`${x}|${y}`, [x, y]);
    }
  };
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => (i === 0 || ids.length <= 12) && add(a, b)));
  return [...pairs.values()];
}
