import { describe, expect, it } from 'vitest';
import { adviceFor, markSeen, suggestedIds } from './advice';
import { parse, serialize } from './file';
import type { Project, XUser } from './model';
import { emptyProject, mergeFollowers, mergeLookup } from './project';

const now = '2026-01-11T00:00:00.000Z';
const user = (id: string, over: Partial<XUser> = {}): XUser => ({ id, username: `user_${id}`, name: `Name ${id}`, bio: '', photo: '', createdAt: `2019-01-${id.padStart(2, '0')}T00:00:00Z`, followers: 80, following: 90, posts: 100, protected: false, ...over });
function sample(...followers: XUser[]): Project {
  const project = { ...emptyProject(), head: '1' };
  mergeLookup(project, [user('1')], now);
  mergeFollowers(project, '1', followers, null, now);
  return project;
}
const about = (project: Project, id: string) => adviceFor(project.profiles.find((p) => p.id === id)!, project);
const kinds = (project: Project, id: string) => {
  const a = about(project, id)!;
  return [a.suggest, a.look.map((r) => r.kind), a.skip.map((r) => r.kind)];
};

describe('suggestions', () => {
  it('say nothing about the main profile or an ordinary one', () => {
    const project = sample(user('2'));
    expect(about(project, '1')).toBeNull();
    expect(kinds(project, '2')).toEqual([null, [], []]);
  });

  it('suggest skipping what would cost and tell little', () => {
    const project = sample(user('2', { followers: 2, following: 900 }), user('3', { protected: true }), user('4', { followers: 200_000 }), user('5', { posts: 0 }), user('6', { followers: null, following: null, posts: null }));
    expect(kinds(project, '2')).toEqual(['skip', [], ['follows-many', 'few-followers']]);
    expect([kinds(project, '3')[2], kinds(project, '4')[2], kinds(project, '5')[2]]).toEqual([['private'], ['huge'], ['silent']]);
    expect(kinds(project, '6')[0]).toBeNull();
    mergeFollowers(project, '2', [], null, now);
    expect(kinds(project, '2')[0]).toBeNull();
  });

  it('suggest highlighting what stands out, even when its followers are not worth paying', () => {
    const project = sample(user('2', { bio: 'Same words here', followers: 1 }), user('3', { bio: 'same  WORDS here' }), user('4', { posts: 400_000 }), user('5'));
    expect(kinds(project, '2')).toEqual(['highlight', ['bio'], ['few-followers']]);
    expect(about(project, '2')!.look).toEqual([{ kind: 'bio', ids: ['3'] }]);
    expect(kinds(project, '4')).toEqual(['highlight', ['rhythm'], []]);
    mergeLookup(project, [user('9')], now);
    mergeFollowers(project, '9', [user('5')], null, now);
    expect(about(project, '5')!.look).toEqual([{ kind: 'joins', names: ['@user_1', '@user_9'], ids: ['1', '9'] }]);
    mergeLookup(project, [user('5', { username: 'other' })], now);
    expect(about(project, '5')!.look[1]).toEqual({ kind: 'renamed', from: 'user_5' });
  });

  it('call attention only until the person highlights them', () => {
    const project = sample(user('2', { bio: 'Same words here' }), user('3', { bio: 'Same words here' }), user('4', { followers: 1 }), user('5'));
    expect([...suggestedIds(project)].sort()).toEqual(['2', '3']);
    project.profiles.find((p) => p.id === '3')!.starred = true;
    expect([...suggestedIds(project)]).toEqual(['2']);
  });

  it('stop once seen, and come back only for a new reason', async () => {
    const bio = { bio: 'Same words here' };
    const project = sample(user('2', bio), user('3', bio), user('5'));
    markSeen(project, '2', true);
    expect([...suggestedIds(project)]).toEqual(['3']);
    const file = parse(await serialize(project));
    if (file.kind !== 'plain') throw new Error('expected a readable file');
    expect([...suggestedIds(file.project)]).toEqual(['3']);
    mergeFollowers(project, '1', [user('6', bio), user('2', bio)], null, now);
    expect(suggestedIds(project).has('2')).toBe(false);
    mergeLookup(project, [user('9')], now);
    mergeFollowers(project, '9', [user('2', bio)], null, now);
    expect(suggestedIds(project).has('2')).toBe(true);
    markSeen(project, '2', true);
    expect(suggestedIds(project).has('2')).toBe(false);
    markSeen(project, '2', false);
    expect(suggestedIds(project).has('2')).toBe(true);
  });

  it('count the same day only from three accounts', () => {
    const day = { createdAt: '2020-05-05T10:00:00Z' };
    expect(kinds(sample(user('2', day), user('3', day)), '2')[0]).toBeNull();
    expect(kinds(sample(user('2', day), user('3', day), user('4', day)), '2')).toEqual(['highlight', ['day'], []]);
  });
});
