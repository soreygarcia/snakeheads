import { expect, it } from 'vitest';
import { GraphIndex } from '../graph/graph';
import { allAdvice, markSeen, suggestedIds } from './advice';
import type { Project, XUser } from './model';
import { notableIds } from './notable';
import { emptyProject, mergeFollowers, mergeLookup, noteFollows } from './project';

const now = '2026-01-11T00:00:00.000Z';
const user = (id: string, over: Partial<XUser> = {}): XUser => ({ id, username: `user_${id}`, name: `Name ${id}`, bio: '', photo: '', createdAt: `2019-01-${id.padStart(2, '0')}T00:00:00Z`, followers: 80, following: 90, posts: 100, protected: false, ...over });
const shown = (project: Project) => {
  const advice = allAdvice(project);
  return [...notableIds(project, advice, suggestedIds(project, advice), new GraphIndex(project))].map(Number).sort((a, b) => a - b);
};

it('keeps those that shine, those touched by the person and whoever joins them', () => {
  const project = { ...emptyProject(), head: '1' };
  mergeLookup(project, [user('1')], now);
  mergeFollowers(project, '1', [
    user('2'),
    user('3', { followers: 0, posts: 0, following: 5 }),
    user('4', { followers: 0, following: 900 }),
    user('5', { followers: 2, following: 900 }),
    user('6', { followers: 9000 }),
    user('7', { posts: 400_000 }),
    user('8'),
    user('9'),
    user('10'),
    user('11', { posts: 0, following: 900, followers: 3 }),
  ], null, now);
  expect(shown(project)).toEqual([1, 5, 6, 7]);
  project.profiles.find((p) => p.id === '3')!.starred = true;
  project.profiles.find((p) => p.id === '8')!.notes = 'x';
  noteFollows(project, [['9', '10']]);
  expect(shown(project)).toEqual([1, 3, 5, 6, 7, 8, 9, 10]);
  // Someone in between stays even once seen: it's what joins two accounts.
  mergeLookup(project, [user('20')], now);
  mergeFollowers(project, '20', [user('2')], null, now);
  markSeen(project, '2', true);
  expect(shown(project)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 20]);
});
