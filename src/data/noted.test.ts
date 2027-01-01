import { describe, expect, it } from 'vitest';
import { GraphIndex } from '../graph/graph';
import { parse, serialize } from './file';
import type { Project, XUser } from './model';
import { startingPoints } from './patterns';
import { emptyProject, mergeFollowers, mergeLookup, noteFollows, projectFrom, removeNoted } from './project';

const now = '2026-01-11T00:00:00.000Z';
const user = (id: string): XUser => ({ id, username: `user_${id}`, name: id, bio: '', photo: '', createdAt: null, followers: 9, following: 9, posts: 9, protected: false });
function sample(): Project {
  const project = { ...emptyProject(), head: '1' };
  mergeLookup(project, [user('1'), user('2')], now);
  mergeFollowers(project, '1', [user('3')], null, now);
  return project;
}

describe('connections noted by hand', () => {
  it('join two profiles, never repeat, and never touch what X said', () => {
    const project = sample();
    expect(noteFollows(project, [['3', '2'], ['3', '2'], ['3', '1'], ['2', '2'], ['2', '99']])).toBe(1);
    const graph = new GraphIndex(project);
    expect(graph.path('2', '1')).toEqual(['2', '3', '1']);
    expect([graph.notedBetween('2', '3'), graph.notedBetween('3', '1')]).toEqual(['all', null]);
    removeNoted(project, '3', '1');
    removeNoted(project, '3', '2');
    expect(project.follows).toEqual([{ source: '3', target: '1' }]);
  });

  it('become X’s when X confirms them, and are told apart until then', () => {
    const project = sample();
    noteFollows(project, [['1', '3']]);
    expect(new GraphIndex(project).notedBetween('1', '3')).toBe('part');
    noteFollows(project, [['3', '2']]);
    expect(mergeFollowers(project, '2', [user('3')], null, now).newFollows).toBe(1);
    expect(project.follows.filter((f) => f.target === '2')).toEqual([{ source: '3', target: '2' }]);
  });

  it('keep a loose profile in the list of starting points', () => {
    const project = sample();
    noteFollows(project, [['2', '1']]);
    expect(startingPoints(project).map((g) => g.id)).toEqual(['1', '2']);
  });

  it('survive saving and starting a project from a profile, still marked', async () => {
    const project = sample();
    noteFollows(project, [['3', '2']]);
    const back = parse(await serialize(project));
    expect(back.kind === 'plain' && back.project.follows).toEqual(project.follows);
    expect(projectFrom(project, '2', project.settings).follows).toEqual([{ source: '3', target: '2', manual: true }]);
  });
});
