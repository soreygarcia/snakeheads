import { describe, expect, it } from 'vitest';
import { adviceFor } from '../data/advice';
import { parse, serialize } from '../data/file';
import { arrivals, compareGroups } from '../data/insights';
import { startingPoints } from '../data/patterns';
import { mergeSide, parsePostLink, parseUsername, projectFrom } from '../data/project';
import { GraphIndex } from '../graph/graph';
import { exampleProject } from './project';
import { cast, EXAMPLE_NAME, exampleAnswer, flake, NEW_PROFILE, POSTS, postLink } from './world';

const NOW = Date.parse('2027-01-01T12:00:00.000Z');

describe.each(['en', 'es'] as const)('the example in %s', (lang) => {
  const p = exampleProject(lang, NOW);
  it('has nobody whose username could exist on X', () => {
    const more = exampleAnswer({ op: 'followers', id: cast('bear'), max: 50, token: null, bearer: '' }, p.example!, NOW);
    const names = [...p.profiles.flatMap((x) => [x.username, ...(x.past ?? []).map((y) => y.username)]), ...(more.ok ? more.users! : []).map((x) => x.username)];
    for (const name of [...names, NEW_PROFILE]) {
      expect(name).toMatch(/^[a-z0-9_]{16,20}$/);
      expect(parseUsername(name)).toBe(null);
      expect(parseUsername(name, EXAMPLE_NAME)).toBe(name);
    }
  });
  it('loads nothing from anywhere', () => {
    for (const x of p.profiles) for (const url of [x.photo, x.extra!.banner]) expect(url === '' || url.startsWith('data:image/svg+xml,')).toBe(true);
    for (const x of p.profiles) expect(x.extra!.link === '' || new URL(x.extra!.link).host.endsWith('.example')).toBe(true);
  });
  it('has something of everything', () => {
    const graph = new GraphIndex(p);
    const bear = cast('bear');
    expect(graph.path(bear, p.head!)).toBe(null);
    expect(graph.follows(cast('cloud'), p.head!) && graph.follows(p.head!, cast('cloud'))).toBe(true);
    expect(p.follows.some((f) => f.manual) && p.follows.some((f) => f.via)).toBe(true);
    expect(adviceFor(p.profiles.find((x) => x.id === cast('cat'))!, p)!.look.map((r) => r.kind)).toContain('renamed');
    expect(adviceFor(p.profiles.find((x) => x.id === flake(2))!, p)!.look.map((r) => r.kind)).toEqual(expect.arrayContaining(['link', 'bio', 'day', 'rhythm']));
    expect(compareGroups(p.profiles, p.follows, startingPoints(p)).length).toBeGreaterThanOrEqual(3);
    expect(arrivals(p.profiles, p.follows, p.head!)).toHaveLength(40);
    expect(p.profiles.length).toBeGreaterThan(70);
  });
  it('the bear gets joined once its followers come', () => {
    const q = structuredClone(p);
    const a = exampleAnswer({ op: 'followers', id: cast('bear'), max: 20, token: null, bearer: '' }, q.example!, NOW);
    if (!a.ok) throw new Error(a.code);
    mergeSide(q, cast('bear'), 'followers', a.users!, a.next ?? null, new Date(NOW).toISOString());
    expect(new GraphIndex(q).path(cast('bear'), q.head!)).toHaveLength(3);
  });
  it('stays an example when saved, and in a project made from it', async () => {
    const back = parse(await serialize(p));
    expect(back.kind === 'plain' && back.project.example).toEqual({ at: new Date(NOW).toISOString(), lang });
    expect(projectFrom(p, cast('cloud'), p.settings).example).toEqual(p.example);
  });
});

it('goes on where a list was, ends it, and only knows its own', () => {
  const at = { at: new Date(NOW).toISOString(), lang: 'en' as const };
  const ask = (token: string | null) => exampleAnswer({ op: 'following', id: cast('sun'), max: 20, token, bearer: '' }, at, NOW);
  expect(ask(null)).toMatchObject({ ok: true, next: null, users: [{}] });
  const first = exampleAnswer({ op: 'followers', id: cast('penguin'), max: 20, token: null, bearer: '' }, at, NOW);
  const second = exampleAnswer({ op: 'followers', id: cast('penguin'), max: 20, token: 'p20', bearer: '' }, at, NOW);
  if (!first.ok || !second.ok) throw new Error();
  expect(new Set([...first.users!, ...second.users!].map((u) => u.id)).size).toBe(40);
  expect(exampleAnswer({ op: 'user', username: 'somebody_real', bearer: '' }, at, NOW)).toEqual({ ok: false, code: 'example-only' });
  expect(exampleAnswer({ op: 'user', id: cast('volcano'), bearer: '' }, at, NOW)).toEqual({ ok: false, code: 'suspended' });
  for (const id of Object.keys(POSTS)) expect(parsePostLink(postLink(id), EXAMPLE_NAME)?.id).toBe(id);
  expect(parsePostLink(postLink('501'))).toBe(null);
});
