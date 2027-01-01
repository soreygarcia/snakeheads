import { describe, expect, it } from 'vitest';
import type { Profile } from './model';
import { emptyProject } from './project';
import { ageDays, applyFilters, leanOf, noFilters, pile, postsPerDay, recentPerDay, relationOf, sortProfiles, spotsFor, startingPoints } from './patterns';

const profile = (id: string, extra: Partial<Profile> = {}): Profile => ({
  id, username: `invented_${id}`, name: id, bio: '', photo: '', createdAt: '2026-01-01T00:00:00.000Z', followers: 9, following: 99, posts: 50, protected: false,
  fetchedAt: '2026-01-11T00:00:00.000Z', lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: { state: 'none' }, ...extra,
});

describe('patterns', () => {
  it('counts age up to when X was asked, not up to today', () => {
    expect(ageDays(profile('1'))).toBe(10);
    expect(postsPerDay(profile('1'))).toBe(5);
    expect(ageDays(profile('1', { createdAt: '2026-01-10T23:00:00.000Z' }))).toBe(1);
  });

  it('leaves out profiles without the data instead of guessing', () => {
    const list = [profile('1'), profile('2', { createdAt: null }), profile('3', { posts: null }), profile('4', { followers: null })];
    expect(spotsFor('created', list).map((s) => s.id)).toEqual(['1', '3', '4']);
    expect(spotsFor('rhythm', list).map((s) => s.id)).toEqual(['1', '4']);
    expect(spotsFor('following', list).map((s) => s.id)).toEqual(['1', '2', '3']);
    expect(spotsFor('following', list)[0]).toMatchObject({ x: 1, y: 2 });
  });

  it('keeps accounts with no posts or followers on the chart', () => {
    const none = profile('1', { posts: 0, followers: 0, following: 0 });
    for (const chart of ['rhythm', 'following'] as const) expect(Number.isFinite(spotsFor(chart, [none])[0].y)).toBe(true);
  });

  it('piles up close ones without overlaps and leaves lone ones on the line', () => {
    const xs = [100, 3, 0, 1, 2, 0];
    const ys = pile(xs, 5);
    expect(ys[0]).toBe(0);
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(xs[i] - xs[j], ys[i] - ys[j])).toBeGreaterThanOrEqual(10);
  });

  it('sorts either way with missing data last', () => {
    const list = [profile('a', { followers: 5 }), profile('b', { followers: null }), profile('c', { followers: 7 })];
    expect(sortProfiles(list, 'followers', true, () => 0).map((p) => p.id)).toEqual(['c', 'a', 'b']);
    expect(sortProfiles(list, 'followers', false, () => 0).map((p) => p.id)).toEqual(['a', 'c', 'b']);
  });

  it('groups by plain arithmetic, also with zeros and missing numbers', () => {
    const of = (following: number | null, followers: number | null) => relationOf(profile('x', { following, followers }));
    expect([of(200, 2), of(30, 10), of(10, 10), of(5, 10), of(0, 0), of(9, 0), of(12, 0), of(null, 3)]).toEqual(['far-more', 'more', 'similar', 'fewer', 'similar', 'more', 'far-more', null]);
  });

  it('filters by what the person chose, and keeps unknown numbers', () => {
    const list = [profile('a', { followers: 2 }), profile('b', { followers: 50, starred: true }), profile('c', { followers: null })];
    expect(applyFilters(list, noFilters())).toHaveLength(3);
    expect(applyFilters(list, { ...noFilters(), minFollowers: 10 }).map((p) => p.id)).toEqual(['b', 'c']);
    expect(applyFilters(list, { ...noFilters(), starred: true }).map((p) => p.id)).toEqual(['b']);
  });

  it('compares two dates only when they are a day apart or more', () => {
    const past = (at: string, posts: number) => ({ at, username: 'x', name: 'x', followers: 1, following: 1, posts, likes: null });
    expect(recentPerDay(profile('1'))).toBeNull();
    expect(recentPerDay(profile('1', { past: [past('2026-01-10T12:00:00.000Z', 40)] }))).toBeNull();
    expect(recentPerDay(profile('1', { past: [past('2026-01-06T00:00:00.000Z', 40), past('2026-01-10T12:00:00.000Z', 45)] }))).toBe(2);
    expect(recentPerDay(profile('1', { past: [past('2026-01-06T00:00:00.000Z', 80)] }))).toBe(0);
  });

  it('places the hour in UTC, and leaves out what X did not say', () => {
    expect(spotsFor('hours', [profile('1', { createdAt: '2026-01-01T06:30:00.000Z' })])[0].y).toBe(6.5);
    expect(spotsFor('media', [profile('1')])).toEqual([]);
  });

  it('colors only big differences between following and followers', () => {
    const of = (following: number | null, followers: number | null) => leanOf(profile('x', { following, followers }));
    expect([of(10, 5000), of(0, 100), of(2000, 3), of(100, 0)]).toEqual(['followed', 'followed', 'follows', 'follows']);
    expect([of(1, 40), of(60, 0), of(500, 500), of(200, 1500), of(null, 9000)]).toEqual([null, null, null, null, null]);
  });

  it('lists what the map was built from, and keeps only the chosen parts', () => {
    const when = '2026-01-11T00:00:00.000Z';
    const project = { ...emptyProject(), head: '1', profiles: [
      profile('3', { lookedUpAt: when }), // added by hand, loose
      profile('4', { lookedUpAt: when }), // a follower that was only updated
      profile('5'),
      profile('2', { lookedUpAt: when, followersAt: when }),
      profile('1', { lookedUpAt: when, followersAt: when }),
    ], follows: [{ source: '4', target: '1' }, { source: '5', target: '2' }] };
    expect(startingPoints(project).map((g) => `${g.id}:${g.count}`)).toEqual(['1:2', '3:1', '2:2']);
    const only = (...groups: string[]) => applyFilters(project.profiles, { ...noFilters(), groups }, [], project.follows).map((p) => p.id).sort();
    expect([only('1'), only('2'), only('1', '2'), only('3'), only()]).toEqual([['1', '4'], ['2', '5'], ['1', '2', '4', '5'], ['3'], ['1', '2', '3', '4', '5']]);
  });
});

it('an account whose follows were asked for has them in its group, and they don’t become accounts of their own', () => {
  const p = emptyProject();
  p.profiles = [profile('1', { lookedUpAt: when2, followingAt: when2 }), profile('2', { lookedUpAt: when2 }), profile('3')];
  p.follows = [{ source: '1', target: '2', via: 'following' }];
  expect(startingPoints(p).map((s) => [s.id, s.count])).toEqual([['1', 2]]);
  expect(applyFilters(p.profiles, { ...noFilters(), groups: ['1'] }, [], p.follows).map((x) => x.id)).toEqual(['1', '2']);
});
const when2 = '2026-01-01T00:00:00.000Z';
