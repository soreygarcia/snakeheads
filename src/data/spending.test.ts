import { expect, it } from 'vitest';
import { exampleProject } from '../example/project';
import { parse, serialize } from './file';
import { removeProfile } from './project';
import { byDay, byKind, estimateSpending, sumOf } from './spending';

const now = Date.parse('2027-01-20T15:00:00Z');
const open = (text: string) => {
  const file = parse(text);
  if (file.kind !== 'plain') throw new Error(file.kind);
  return file.project;
};

it('saves every request with its date, kind and cost', async () => {
  const project = exampleProject('en', now);
  project.spending[0].unsure = true;
  expect(open(await serialize(project)).spending).toEqual(project.spending);
});

it('adds up the same by kind and by day as in total', () => {
  const { spending } = exampleProject('en', now);
  const total = sumOf(spending);
  expect(total.requests).toBe(37);
  for (const parts of [byKind(spending), byDay(spending)]) {
    expect(parts.reduce((n, x) => n + x.sum.usd, 0)).toBeCloseTo(total.usd);
    expect(parts.reduce((n, x) => n + x.sum.requests, 0)).toBe(total.requests);
  }
  const days = byDay(spending).map((d) => d.day);
  expect(days).toEqual([...days].sort().reverse());
});

it('works out the past of a file from before the history, never more than was paid', async () => {
  const project = exampleProject('en', now);
  const raw = JSON.parse(await serialize(project));
  delete raw.spending;
  const guessed = open(JSON.stringify(raw)).spending;
  expect(guessed.every((x) => x.guess)).toBe(true);
  // Those files had only these kinds.
  const old = project.spending.filter((x) => ['user', 'followers', 'following', 'reposts'].includes(x.kind));
  const known = guessed.filter((x) => x.kind !== 'other');
  expect(known.map((x) => [x.at, x.kind, x.about])).toEqual(old.map((x) => [x.at, x.kind, x.about]));
  known.forEach((x, i) => expect(x.profiles).toBeLessThanOrEqual(old[i].profiles));
  // A new file that spent nothing stays at nothing.
  raw.spending = [];
  expect(open(JSON.stringify(raw)).spending).toEqual([]);
});

it('ignores dates a file never had', () => {
  const project = exampleProject('en', now);
  project.posts = [];
  project.follows = [];
  project.profiles = [{ ...project.profiles[0], fetchedAt: new Date(0).toISOString(), lookedUpAt: null, past: [], followersAt: null, followingAt: undefined }];
  expect(estimateSpending(project)).toEqual([]);
});

it('drops broken entries and keeps the cost of a removed profile without saying whose it was', async () => {
  const project = exampleProject('en', now);
  const before = sumOf(project.spending);
  const id = project.head!;
  removeProfile(project, id);
  expect(sumOf(project.spending)).toEqual(before);
  expect(project.spending.some((x) => x.about === id)).toBe(false);
  const raw = JSON.parse(await serialize(project));
  raw.spending.push({ at: 'x', kind: 'user', usd: 1 }, { at: raw.savedAt, kind: 'odd', usd: 1 }, { at: raw.savedAt, kind: 'user', usd: -5 }, null);
  expect(open(JSON.stringify(raw)).spending).toEqual(project.spending);
});
