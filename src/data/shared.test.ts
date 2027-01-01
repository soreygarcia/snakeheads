import { describe, expect, it } from 'vitest';
import type { Extra, Profile } from './model';
import { sharedGroups } from './shared';

const extra = (x: Partial<Extra> = {}): Extra => ({ likes: 1, media: 1, listed: 0, verifiedFollowers: 0, location: '', link: '', banner: 'https://pbs.twimg.com/b', verified: '', identity: false, parody: false, ...x });
const profile = (id: string, more: Partial<Profile> = {}): Profile => ({
  id, username: `invented_${id}`, name: `Name ${id}`, bio: '', photo: 'https://pbs.twimg.com/p.jpg', createdAt: `2020-01-0${id}T00:00:00.000Z`, followers: 1, following: 1, posts: 1, protected: false, extra: extra(),
  fetchedAt: '2026-01-11T00:00:00.000Z', lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: { state: 'none' }, ...more,
});
const kinds = (list: Profile[]) => sharedGroups(list).map((g) => `${g.kind}:${g.value}:${g.ids.join('')}`);

describe('what profiles have in common', () => {
  it('finds nothing between different ones', () => expect(kinds([profile('1'), profile('2')])).toEqual([]));
  it('groups what is exactly alike', () => {
    expect(kinds([
      profile('1', { bio: 'I love  Café #cats', extra: extra({ link: 'https://www.shop.example/a/?utm=1', location: 'Bogotá' }) }),
      profile('2', { bio: 'i love cafe #cats', extra: extra({ link: 'http://shop.example/a', location: 'bogota ' }) }),
      profile('3', { bio: 'Other #Cats', username: 'ana12345' }),
      profile('4', { username: 'eva99999', createdAt: '2020-01-03T20:00:00.000Z' }),
    ])).toEqual(['link:shop.example/a:12', 'bio:I love Café #cats:12', 'day:2020-01-03:34', 'tag:#cats:123', 'location:Bogotá:12', 'digits::34']);
  });
  it('does not take missing data for an empty one', () => {
    expect(kinds([profile('1', { extra: undefined }), profile('2', { extra: undefined })])).toEqual([]);
    expect(kinds([profile('1', { extra: extra({ banner: '' }) }), profile('2', { extra: extra({ banner: '' }) })])).toEqual(['no-banner::12']);
  });
});
