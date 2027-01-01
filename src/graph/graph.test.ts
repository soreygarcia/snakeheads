import { describe, expect, it } from 'vitest';
import type { XUser } from '../data/model';
import { emptyProject, mergeFollowers, mergeLookup, mergeReposts } from '../data/project';
import { GraphIndex, postNodeId } from './graph';

const NOW = '2026-01-01T00:00:00.000Z';
const user = (id: string): XUser => ({ id, username: `invented_${id}`, name: id, bio: '', photo: '', createdAt: null, followers: 1, following: 1, posts: 1, protected: false });

describe('the way between two profiles', () => {
  it('starts missing for a loose profile and appears when a follower is shared', () => {
    const p = emptyProject();
    mergeLookup(p, [user('1')], NOW);
    p.head = '1';
    mergeFollowers(p, '1', [user('2'), user('3')], null, NOW);
    mergeLookup(p, [user('9')], NOW);
    expect(p.head).toBe('1');
    expect(new GraphIndex(p).path('9', '1')).toBeNull();
    mergeFollowers(p, '9', [user('8'), user('3')], null, NOW);
    expect(new GraphIndex(p).path('9', '1')).toEqual(['9', '3', '1']);
    expect(new GraphIndex(p).path('1', '1')).toEqual(['1']);
    expect(new GraphIndex(p).path('404', '1')).toBeNull();
  });
  it('can go through a post', () => {
    const p = emptyProject();
    mergeLookup(p, [user('1'), user('9')], NOW);
    mergeReposts(p, { id: '77', author: '' }, [user('1'), user('9')], null, NOW);
    expect(new GraphIndex(p).path('9', '1')).toEqual(['9', postNodeId('77'), '1']);
    expect(new GraphIndex(p).postsOf('9').map((n) => n.id)).toEqual([postNodeId('77')]);
    expect(new GraphIndex(p, undefined, () => false).path('9', '1')).toBeNull();
  });
});
