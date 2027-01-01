import type { Profile } from './model';
import { foldText } from './project';

export type SharedKind = 'link' | 'bio' | 'name' | 'day' | 'tag' | 'location' | 'digits' | 'no-photo' | 'no-banner';

/** Profiles that have something exactly in common. A fact to look at, not a conclusion. */
export interface Shared {
  kind: SharedKind;
  /** What they share, as one of them has it. Empty for the last three kinds. */
  value: string;
  ids: string[];
}

const ORDER: SharedKind[] = ['link', 'bio', 'name', 'day', 'tag', 'location', 'digits', 'no-photo', 'no-banner'];

export const hasDefaultPhoto = (p: Profile): boolean => !p.photo || p.photo.includes('/default_profile_images/');
/** X offers names like these when someone doesn't choose one. */
export const endsInDigits = (p: Profile): boolean => /\d{5,}$/.test(p.username);

/** A link without what changes from one visit to another. */
export function plainLink(link: string): string {
  try {
    const url = new URL(link);
    return `${url.host.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return '';
  }
}

export function sharedGroups(profiles: Profile[]): Shared[] {
  const groups = new Map<string, Shared>();
  const add = (kind: SharedKind, key: string, value: string, id: string) => {
    const at = `${kind} ${key}`;
    const group = groups.get(at) ?? { kind, value, ids: [] };
    if (!group.ids.includes(id)) group.ids.push(id);
    groups.set(at, group);
  };
  const plain = (text: string) => foldText(text).replace(/\s+/g, ' ').trim();
  for (const p of profiles) {
    const link = p.extra && plainLink(p.extra.link);
    if (link) add('link', link, link, p.id);
    const bio = plain(p.bio);
    if (bio.length >= 8) add('bio', bio, p.bio.replace(/\s+/g, ' ').trim(), p.id);
    const name = plain(p.name);
    if (name && name !== plain(p.username)) add('name', name, p.name, p.id);
    if (p.createdAt) add('day', p.createdAt.slice(0, 10), p.createdAt.slice(0, 10), p.id);
    for (const [, tag] of p.bio.matchAll(/(?<![\w@#/.])([@#][\p{L}\p{N}_]{2,})/gu)) add('tag', plain(tag), tag, p.id);
    const location = p.extra && plain(p.extra.location);
    if (location) add('location', location, p.extra!.location, p.id);
    if (endsInDigits(p)) add('digits', '', '', p.id);
    if (hasDefaultPhoto(p)) add('no-photo', '', '', p.id);
    if (p.extra && !p.extra.banner) add('no-banner', '', '', p.id);
  }
  return [...groups.values()].filter((g) => g.ids.length > 1).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.ids.length - a.ids.length || a.value.localeCompare(b.value));
}
