import { expect, it } from 'vitest';
import { exampleProject } from '../example/project';
import { aboutId, amplified, billOf, bursts, edgesOf, hasExtras, mergeTopicPeople, mergeTweets, parseTopic } from './extras';
import { parse, serialize } from './file';
import { costOf } from './gate';
import { removeProfile } from './project';

const now = '2027-01-01T12:00:00.000Z';
const project = () => exampleProject('es', Date.parse(now));

it('reads a hashtag, a link and a phrase', () => {
  expect(parseTopic('#Hielo')).toMatchObject({ kind: 'tag', text: 'Hielo' });
  expect(parseTopic('https://iceberg.example/x')?.kind).toBe('link');
  expect(parseTopic('un soplito')?.kind).toBe('phrase');
  expect(parseTopic('a')).toBeNull();
});

it('adds tweets to those that were there, without repeating any', () => {
  const p = project();
  const one = p.profiles.find((x) => x.tweets?.length)!;
  const before = one.tweets!.length;
  mergeTweets(p, one.id, [one.tweets![0], { id: '9990000000000000', at: now, kind: 'post', tags: [], links: [] }], now);
  const after = p.profiles.find((x) => x.id === one.id)!.tweets!;
  expect(after).toHaveLength(before + 1);
  expect(edgesOf(after)?.newest).toBe('9990000000000000');
});

it('adds people of a topic only once', () => {
  const p = project();
  const about = aboutId('mentions', p.head!);
  const use = { id: '9990000000000001', at: now, author: p.profiles[1].id, kind: 'post' as const };
  mergeTopicPeople(p, about, [use], [], now);
  mergeTopicPeople(p, about, [use], [], now);
  expect(p.topics.find((x) => x.id === about.id)!.uses).toHaveLength(1);
});

it('finds those seconds apart, each in one group', () => {
  const at = (s: number) => new Date(Date.parse(now) + s * 1000).toISOString();
  const points = [0, 5, 9, 400, 401, 9000].map((s, i) => ({ author: String(i), at: at(s) }));
  expect(bursts(points)).toEqual([{ ids: ['0', '1', '2'], at: at(0), seconds: 9 }]);
  // The same account three times isn't three accounts.
  expect(bursts([0, 1, 2].map((s) => ({ author: 'a', at: at(s) })))).toEqual([]);
});

it('says what each thing costs at most', () => {
  const { settings } = project();
  for (const [kind, usd] of [['rhythm', 0.005], ['tweets', 0.1], ['affiliates', 0.2], ['count', 0.005]] as const) expect(costOf(billOf(kind, { ...settings, perClick: 20 }), settings)).toBeCloseTo(usd);
});

it('keeps everything in the file, and forgets a removed person everywhere', async () => {
  const p = project();
  expect(p.topics.length).toBeGreaterThan(1);
  expect(p.posts.some((x) => x.times)).toBe(true);
  const back = parse(await serialize(p));
  if (back.kind !== 'plain') throw new Error('not plain');
  expect(back.project.topics).toEqual(p.topics);
  const asked = (x: typeof p) => x.profiles.map(({ id, activity, tweets, tweetsAt, lists, listsAt, listsPage }) => ({ id, activity, tweets, tweetsAt, lists, listsAt, listsPage }));
  expect(asked(back.project)).toEqual(asked(p));
  expect(back.project.posts).toEqual(p.posts);
  expect(back.project.spending).toEqual(p.spending);
  const who = p.topics.find((x) => x.uses.length)!.uses[0].author;
  removeProfile(p, who);
  expect(JSON.stringify(p.topics)).not.toContain(`"author":"${who}"`);
  expect(p.posts.some((x) => x.times && who in x.times)).toBe(false);
});

it('the example has something for every screen', () => {
  const p = project();
  expect(p.profiles.filter(hasExtras).length).toBeGreaterThan(8);
  expect(amplified(p.profiles)[0].ids.length).toBeGreaterThan(3);
  expect(bursts(p.topics.find((x) => x.kind === 'tag')!.uses)[0].ids.length).toBeGreaterThan(5);
  expect(p.profiles.some((x) => x.lists?.length)).toBe(true);
});
