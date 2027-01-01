import { describe, expect, it } from 'vitest';
import { alikeHubs, arrivals, commonWords, compareGroups, traitCombos, waysBetween } from './insights';
import type { Extra, Profile } from './model';

const extra = (x: Partial<Extra> = {}): Extra => ({ likes: 1, media: 1, listed: 0, verifiedFollowers: 0, location: '', link: '', banner: 'https://pbs.twimg.com/b', verified: '', identity: false, parody: false, ...x });
const profile = (id: string, more: Partial<Profile> = {}): Profile => ({
  id, username: `invented_${id}`, name: `Name ${id}`, bio: `about ${id}`, photo: 'https://pbs.twimg.com/p.jpg', createdAt: '2020-01-01T00:00:00.000Z', followers: 50, following: 50, posts: 1, protected: false, extra: extra(),
  fetchedAt: '2026-01-11T00:00:00.000Z', lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: { state: 'none' }, ...more,
});

describe('insights', () => {
  it('groups the traits that come together, most first', () => {
    const both = { bio: '', photo: '' };
    expect(traitCombos([profile('1'), profile('2', both), profile('3', both), profile('4', { bio: ' ' }), profile('5', { extra: undefined })]).map((c) => `${c.traits.join('+')} ${c.ids.length}`)).toEqual(['no-bio+no-photo 2', 'no-bio 1']);
  });
  it('compares groups only when big enough, and only where it is known', () => {
    const people = ['1', '2', '3', '4', '5'].map((id) => profile(id, { createdAt: id < '3' ? '2025-12-01T00:00:00Z' : id === '5' ? null : '2015-01-01T00:00:00Z' }));
    const follows = [...people.map((p) => ({ source: p.id, target: '9' })), { source: '1', target: '8' }];
    const rows = compareGroups([...people, profile('8'), profile('9')], follows, [{ id: '9', name: 'nine' }, { id: '8', name: 'eight' }]);
    expect(rows.map((r) => r.id)).toEqual(['9']);
    expect(rows[0].rates.new).toEqual({ ids: ['1', '2'], of: 4 });
  });
  it('keeps the order X gave, without those noted by hand', () => {
    const people = ['3', '1', '2'].map((id) => profile(id));
    expect(arrivals(people, [{ source: '2', target: '9' }, { source: '1', target: '9', manual: true }, { source: '3', target: '9' }], '9').map((p) => p.id)).toEqual(['2', '3']);
  });
  it('finds words and emojis in several profiles, once each', () => {
    const list = [profile('1', { bio: 'Café café y música 🇨🇴❤️ https://cafe.example' }), profile('2', { bio: 'cafe con la musica ❤ @cafe' }), profile('3', { name: 'Tres 🇨🇴', bio: '' })];
    expect(commonWords(list, false).map((w) => `${w.name} ${w.ids.length}`)).toEqual(['café 2', 'música 2']);
    expect(commonWords(list, true).map((w) => w.ids.join()).sort()).toEqual(['1,2', '1,3']);
  });
  it('joins those alike, but not for being born on the same day in pairs', () => {
    const list = [profile('1', { bio: 'same words here', createdAt: '2021-05-05T00:00:00Z' }), profile('2', { bio: 'same words here' }), profile('3', { createdAt: '2021-05-05T00:00:00Z' })];
    expect(alikeHubs(list).hubs.map((g) => `${g.kind} ${g.ids}`)).toEqual(['bio 1,2']);
  });
  it('joins chosen profiles by their shortest ways, each step once', () => {
    const ways: Record<string, string[]> = { ab: ['a', 'x', 'b'], ac: ['a', 'x', 'c'], bc: ['b', 'x', 'c'] };
    expect(waysBetween(['a', 'b', 'c'], (a, b) => ways[a + b] ?? null)).toEqual([['a', 'x'], ['b', 'x'], ['c', 'x']]);
    expect(waysBetween(['a', 'z'], () => null)).toEqual([]);
  });
});
