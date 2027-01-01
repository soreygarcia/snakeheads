import { describe, expect, it } from 'vitest';
import type { XUser } from './model';
import { emptyProject, mergeFollowers, mergeSide, splitMentions, broughtOf, mergeReposts, parsePostLink, mergeLookup, mergeUsers, parseUsername, projectFrom, removeProfile, replaceCategories, searchProfiles } from './project';

const user = (id: string, extra: Partial<XUser> = {}): XUser => ({
  id, username: `invented_${id}`, name: `Invented ${id}`, bio: '', photo: '', createdAt: null, followers: 1, following: 1, posts: 1, protected: false, ...extra,
});
const NOW = '2026-01-01T00:00:00.000Z';

describe('joining repeated profiles', () => {
  it('adds a connection instead of a second copy', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1'), user('2')], NOW);
    mergeFollowers(p, '1', [user('3'), user('4')], null, NOW);
    const r = mergeFollowers(p, '2', [user('3'), user('5')], null, NOW);
    expect(r).toEqual({ added: ['5'], known: ['3'], newFollows: 2 });
    expect(p.profiles.map((x) => x.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(p.follows.filter((f) => f.source === '3')).toEqual([{ source: '3', target: '1' }, { source: '3', target: '2' }]);
  });

  it('keeps notes, category and reading position, and refreshes what X says (even a new username)', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1'), user('2')], NOW);
    Object.assign(p.profiles[1], { notes: 'mine', categories: ['c', 'd'], page: { state: 'more', token: 'abc' } });
    mergeFollowers(p, '1', [user('2', { username: 'renamed', followers: 9 })], null, '2026-02-01T00:00:00.000Z');
    expect(p.profiles).toHaveLength(2);
    expect(p.profiles[1]).toMatchObject({ username: 'renamed', followers: 9, notes: 'mine', categories: ['c', 'd'], page: { state: 'more', token: 'abc' }, fetchedAt: '2026-02-01T00:00:00.000Z' });
  });

  it('keeps each direction of a mutual follow, without repeating either', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1'), user('2')], NOW);
    mergeFollowers(p, '1', [user('2'), user('2')], null, NOW);
    mergeFollowers(p, '2', [user('1')], null, NOW);
    expect(mergeFollowers(p, '1', [user('2')], null, NOW).newFollows).toBe(0);
    expect(p.follows).toEqual([{ source: '2', target: '1' }, { source: '1', target: '2' }]);
  });

  it('does not join different people who share a display name', () => {
    const p = emptyProject();
    expect(mergeUsers(p, [user('1', { name: 'Same' }), user('2', { name: 'Same' })], NOW).added).toHaveLength(2);
  });

  it('remembers where to go on reading', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1')], NOW);
    mergeFollowers(p, '1', [user('2')], 'next1', NOW);
    expect(p.profiles[0].page).toEqual({ state: 'more', token: 'next1' });
    mergeFollowers(p, '1', [user('3')], null, NOW);
    expect(p.profiles[0].page).toEqual({ state: 'done' });
  });
});

it('removes everything about a profile', () => {
  const p = emptyProject();
  mergeUsers(p, [user('1')], NOW);
  p.head = '1';
  mergeFollowers(p, '1', [user('2'), user('3')], null, NOW);
  removeProfile(p, '2');
  expect(JSON.stringify(p)).not.toContain('invented_2');
  expect(p.follows).toEqual([{ source: '3', target: '1' }]);
});

it('reads usernames as people write them', () => {
  expect(parseUsername(' @Some_One ')).toBe('Some_One');
  expect(parseUsername('https://x.com/Some_One?s=20')).toBe('Some_One');
  expect(parseUsername('https://twitter.com/Some_One/followers')).toBe('Some_One');
  for (const bad of ['', 'two words', 'a'.repeat(16), '../2/tweets', 'https://evil.example/a']) expect(parseUsername(bad)).toBeNull();
});

it('finds profiles by username, name, biography and notes, usernames first', () => {
  const p = emptyProject();
  mergeUsers(p, [user('1', { bio: 'likes café' }), user('2', { username: 'cafe_owner' })], NOW);
  expect(searchProfiles(p.profiles, '@cafe').map((x) => x.id)).toEqual(['2', '1']);
});

describe('not paying twice', () => {
  const LATER = '2026-03-01T00:00:00.000Z';

  it('dates each profile, and apart from that what was asked about it', () => {
    const p = emptyProject();
    mergeLookup(p, [user('1')], NOW);
    mergeFollowers(p, '1', [user('2')], 'tok', LATER);
    expect(p.profiles[0]).toMatchObject({ fetchedAt: NOW, lookedUpAt: NOW, followersAt: LATER });
    expect(p.profiles[1]).toMatchObject({ fetchedAt: LATER, lookedUpAt: null, followersAt: null });
  });

  it('keeps the date of a request that found no followers', () => {
    const p = emptyProject();
    mergeLookup(p, [user('1')], NOW);
    mergeFollowers(p, '1', [], null, LATER);
    expect(p.profiles[0]).toMatchObject({ followersAt: LATER, page: { state: 'done' } });
  });

  it('starts a project from a known profile with all that was read towards it', () => {
    const p = emptyProject();
    mergeLookup(p, [user('1')], NOW);
    mergeFollowers(p, '1', [user('2'), user('3')], null, NOW);
    mergeFollowers(p, '2', [user('4'), user('1')], 'tok', LATER);
    mergeFollowers(p, '4', [user('5')], null, LATER);
    const q = projectFrom(p, '4', p.settings);
    expect(q.profiles.map((x) => x.id)).toEqual(['4', '5']);
    expect(q).toMatchObject({ head: '4', title: '@invented_4', follows: [{ source: '5', target: '4' }] });
    expect(q.profiles[0].followersAt).toBe(LATER);
    q.profiles[0].notes = 'changed';
    expect(p.profiles.find((x) => x.id === '4')!.notes).toBe('');
    expect(projectFrom(p, '2', p.settings).profiles.map((x) => x.id)).toEqual(['1', '2', '3', '4', '5']);
  });
});

describe('several categories', () => {
  it('deleting one leaves the others', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1')], NOW);
    p.profiles[0].categories = ['a', 'b'];
    replaceCategories(p, [{ id: 'b', name: 'B', color: '#112233' }]);
    expect(p.profiles[0].categories).toEqual(['b']);
  });
});

describe('who reposted a post', () => {
  const target = { id: '99', author: 'Head' };
  it('joins pages, repeats nobody and leaves loose people without connections', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1')], NOW);
    p.profiles[0].notes = 'mine';
    mergeReposts(p, target, [user('1'), user('2')], 'abc', NOW);
    mergeReposts(p, target, [user('2'), user('3')], 'def', NOW);
    expect(p.posts).toHaveLength(1);
    expect(p.posts[0]).toMatchObject({ people: ['1', '2', '3'], page: { state: 'more', token: 'def' } });
    expect(p.profiles).toHaveLength(3);
    expect(p.profiles[0].notes).toBe('mine');
    expect(p.follows).toEqual([]);
    mergeReposts(p, target, [], 'ghi', NOW);
    expect(p.posts[0].page).toEqual({ state: 'done' });
    removeProfile(p, '2');
    expect(p.posts[0].people).toEqual(['1', '3']);
  });
  it('reads links, not other things', () => {
    expect(parsePostLink(' https://x.com/invented/status/123?s=20 ')).toEqual({ id: '123', author: 'invented' });
    expect(parsePostLink('twitter.com/invented/status/123/photo/1')).toEqual({ id: '123', author: 'invented' });
    expect(parsePostLink('https://x.com/i/web/status/123')).toEqual({ id: '123', author: '' });
    for (const bad of ['', '123', 'https://x.com/invented', 'https://evil.example/a/status/1', 'https://x.com.evil.example/a/status/1']) expect(parsePostLink(bad)).toBeNull();
  });
});

describe('earlier data', () => {
  it('is kept when something changed or a day passed', () => {
    const p = emptyProject();
    mergeUsers(p, [user('1', { followers: 5 })], NOW);
    mergeUsers(p, [user('1', { followers: 5 })], new Date(Date.parse(NOW) + 3_600_000).toISOString());
    expect(p.profiles[0].past).toBeUndefined();
    mergeUsers(p, [user('1', { followers: 5 })], '2026-02-01T00:00:00.000Z');
    expect(p.profiles[0].past).toHaveLength(1);
    mergeUsers(p, [user('1', { followers: 8, username: 'renamed' })], '2026-03-01T00:00:00.000Z');
    expect(p.profiles[0].past).toMatchObject([{ followers: 5 }, { at: '2026-02-01T00:00:00.000Z', followers: 5 }]);
    expect(p.profiles[0]).toMatchObject({ followers: 8, username: 'renamed' });
  });
});

describe('who a profile follows', () => {
  const start = () => {
    const p = emptyProject();
    mergeLookup(p, [user('1')], NOW);
    return p;
  };
  it('goes the other way, with a date and a place of its own', () => {
    const p = start();
    mergeFollowers(p, '1', [user('2')], 'ins', NOW);
    const r = mergeSide(p, '1', 'following', [user('3'), user('1')], 'outs', '2026-02-01T00:00:00.000Z');
    expect(r.newFollows).toBe(1);
    expect(p.follows).toEqual([{ source: '2', target: '1' }, { source: '1', target: '3', via: 'following' }]);
    expect(p.profiles[0]).toMatchObject({ page: { state: 'more', token: 'ins' }, followersAt: NOW, followingPage: { state: 'more', token: 'outs' }, followingAt: '2026-02-01T00:00:00.000Z' });
    expect([broughtOf(p, '1', 'followers'), broughtOf(p, '1', 'following')]).toEqual([1, 1]);
  });
  it('the same connection from both lists is one, placed in the order of the followers', () => {
    const p = start();
    mergeSide(p, '1', 'following', [user('3')], null, NOW);
    expect(mergeFollowers(p, '3', [user('4'), user('1')], null, '2026-02-01T00:00:00.000Z').newFollows).toBe(1);
    expect(p.follows).toEqual([{ source: '4', target: '3' }, { source: '1', target: '3' }]);
    mergeSide(p, '1', 'following', [user('3')], null, '2026-02-01T00:00:00.000Z');
    expect(p.follows).toHaveLength(2);
  });
  it('confirms one noted by hand', () => {
    const p = start();
    mergeUsers(p, [user('3')], NOW);
    p.follows = [{ source: '1', target: '3', manual: true }];
    mergeSide(p, '1', 'following', [user('3')], null, NOW);
    expect(p.follows).toEqual([{ source: '1', target: '3', via: 'following' }]);
  });
  it('goes along to a new project, without what leads to them', () => {
    const p = start();
    mergeSide(p, '1', 'following', [user('3')], null, NOW);
    mergeFollowers(p, '3', [user('4')], null, NOW);
    expect(projectFrom(p, '1', p.settings).profiles.map((x) => x.id)).toEqual(['1', '3']);
  });
});

it('finds the accounts a biography names, and only those', () => {
  const names = (text: string) => splitMentions(text).flatMap((x) => x.username ?? []);
  expect(names('CEO de @invented_a, antes (@Invented_B). @c')).toEqual(['invented_a', 'Invented_B', 'c']);
  expect(names('me@mail.example @a@social.example x.com/@z @sixteen_letters_ @ #tag @niño')).toEqual([]);
  const bio = 'Hola @invented_a\n@b!';
  expect(splitMentions(bio).map((x) => x.text).join('')).toBe(bio);
});

it('finds the hashtags of a biography', () => {
  const tags = (text: string) => splitMentions(text).flatMap((x) => x.tag ?? []);
  expect(tags('#Invented, #UnSoplitoMás (#niñez2030) @a #2030clima')).toEqual(['Invented', 'UnSoplitoMás', 'niñez2030', '2030clima']);
  expect(tags('#1 in sales, a#b x.example/#part ## &#39; #')).toEqual([]);
});
