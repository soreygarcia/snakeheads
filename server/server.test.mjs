import { request } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer, HOST } from './server.mjs';
import { errorCode, readAnswer, requestUrl } from './x.mjs';

const TOKEN = 'INVENTED-TOKEN-not-a-real-one';
const FOLLOWERS = { op: 'followers', id: '1', max: 20, bearer: TOKEN };
let server;
afterEach(() => new Promise((done) => (server ? server.close(done) : done())));

async function start(askX, now) {
  // The port must be known beforehand, as in real use: Host and Origin are checked against it.
  const port = 20000 + Math.floor(Math.random() * 30000);
  server = createServer({ port, askX, now });
  await new Promise((ok, no) => server.once('error', no).listen(port, HOST, ok));
  return (body, headers = {}, options = {}) =>
    new Promise((resolve, reject) => {
      const req = request({ host: HOST, port, path: '/api/x', method: 'POST', ...options, headers: { Host: `127.0.0.1:${port}`, Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json', ...headers } }, (res) => {
        let text = '';
        res.on('data', (d) => (text += d)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, text, body: JSON.parse(text) }));
      });
      req.on('error', reject).end(typeof body === 'string' ? body : JSON.stringify(body));
    });
}
const answer = (body, status = 200, headers = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers }));
const USER = { id: '2', username: 'invented', name: 'Invented', public_metrics: { followers_count: 1, following_count: 2, tweet_count: 3 } };

describe('local server', () => {
  it('passes an allowed question on to X, and only to X', async () => {
    const x = answer({ data: [USER], meta: { next_token: 'abc' } }, 200, { 'x-rate-limit-remaining': '299', 'x-rate-limit-reset': '100' });
    const r = await (await start(x))(FOLLOWERS);
    expect(r.body).toMatchObject({ ok: true, next: 'abc', limit: { remaining: 299, resetAt: 100_000 }, users: [{ id: '2', followers: 1, posts: 3 }] });
    const [url, init] = x.mock.calls[0];
    expect(url).toMatch(/^https:\/\/api\.x\.com\/2\/users\/1\/followers\?/);
    expect(url).toContain('max_results=20');
    expect(init).toMatchObject({ redirect: 'error', headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('exchanges the keys for read access, only at X', async () => {
    const x = answer({ token_type: 'bearer', access_token: TOKEN });
    const r = await (await start(x))({ op: 'connect', key: 'INVENTEDKEY', secret: 'INVENTEDSECRET' });
    expect(r.body).toMatchObject({ ok: true, bearer: TOKEN });
    const [url, init] = x.mock.calls[0];
    expect(url).toBe('https://api.x.com/oauth2/token');
    expect(init).toMatchObject({ method: 'POST', redirect: 'error', body: 'grant_type=client_credentials', headers: { Authorization: `Basic ${btoa('INVENTEDKEY:INVENTEDSECRET')}` } });
  });

  it('says when the keys are wrong', async () => {
    const r = await (await start(answer({ errors: [{ code: 99 }] }, 403)))({ op: 'connect', key: 'INVENTEDKEY', secret: 'INVENTEDSECRET' });
    expect(r.body.code).toBe('bad-credentials');
  });

  it('turns away other web pages', async () => {
    const x = answer({});
    const ask = await start(x);
    expect((await ask(FOLLOWERS, { Origin: 'https://evil.example' })).status).toBe(403);
    expect((await ask(FOLLOWERS, { Origin: 'null' })).status).toBe(403);
    expect((await ask(FOLLOWERS, { Host: 'evil.example' })).status).toBe(403);
    expect((await ask(FOLLOWERS, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await ask(FOLLOWERS, { 'Content-Type': 'text/plain' })).status).toBe(415);
    expect((await ask('', {}, { method: 'GET' })).status).toBe(403);
    expect(x).not.toHaveBeenCalled();
  });

  it('does not repeat or let through a second request too soon', async () => {
    let now = 1e6;
    const x = vi.fn(async () => new Response(JSON.stringify({ data: [] })));
    const ask = await start(x, () => now);
    await ask(FOLLOWERS);
    expect((await ask(FOLLOWERS)).body).toMatchObject({ code: 'too-fast', notSent: true });
    now += 3000;
    expect((await ask(FOLLOWERS)).body.ok).toBe(true);
    expect(x).toHaveBeenCalledTimes(2);
  });

  it('after a 429, asks nothing until the time X gave', async () => {
    let now = 1e6;
    const x = answer({ title: 'Too Many Requests' }, 429, { 'retry-after': '60' });
    const ask = await start(x, () => now);
    expect((await ask(FOLLOWERS)).body).toMatchObject({ code: 'too-many', limit: { resetAt: now + 60_000 } });
    now += 59_000;
    expect((await ask(FOLLOWERS)).body).toMatchObject({ code: 'too-many', notSent: true });
    expect(x).toHaveBeenCalledTimes(1);
  });

  it('never gives back or writes down the credentials', async () => {
    const logs = ['log', 'error', 'warn', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    const x = vi.fn(async () => {
      throw new Error(`failed with ${TOKEN}`);
    });
    const r = await (await start(x))(FOLLOWERS);
    expect(r.body).toEqual({ ok: false, code: 'offline' });
    for (const l of logs) {
      expect(l).not.toHaveBeenCalled();
      l.mockRestore();
    }
  });

  it('shows no files outside the app', async () => {
    const ask = await start(answer({}));
    for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/server/server.mjs']) expect((await ask('', {}, { method: 'GET', path })).status).toBe(404);
  });
});

it('only knows its own questions', () => {
  expect(requestUrl({ op: 'user', username: 'invented' })).toContain('/2/users/by/username/invented?');
  for (const q of [null, {}, { op: 'tweets' }, { op: 'user', username: '../tweets' }, { op: 'followers', id: '1', max: 51 }, { op: 'followers', id: '1/following', max: 5 }, { op: 'followers', id: '1', max: 5, token: 'a&b=c' }, { op: 'reposts', id: 'x', max: 5 }, { op: 'reposts', id: '1', max: 51 }, { op: 'likes', id: '1', max: 5 }]) expect(requestUrl(q)).toBeNull();
  expect(requestUrl({ op: 'reposts', id: '99', max: 20, token: 'abc' })).toMatch(/\/2\/tweets\/99\/retweeted_by\?.*max_results=20&pagination_token=abc$/);
});

it('recognizes the problems X reports', () => {
  const type = (t) => ({ type: `https://api.x.com/2/problems/${t}` });
  expect(errorCode(401, {})).toBe('bad-credentials');
  expect(errorCode(402, type('credits-depleted'))).toBe('no-credits');
  expect(errorCode(403, type('client-forbidden'))).toBe('no-access');
  expect(errorCode(403, type('not-authorized-for-resource'))).toBe('private');
  expect(errorCode(403, { ...type('not-authorized-for-resource'), detail: 'client IP not allowed: 1.2.3.4' })).toBe('ip-blocked');
  expect(errorCode(429, type('usage-capped'))).toBe('usage-capped');
  expect(errorCode(429, {})).toBe('too-many');
  expect(readAnswer('user', 200, { errors: [{ ...type('resource-not-found'), detail: 'User has been suspended: [x].' }] })).toMatchObject({ ok: false, code: 'suspended' });
  expect(readAnswer('user', 200, { errors: [type('resource-not-found')] })).toMatchObject({ ok: false, code: 'not-found' });
  expect(readAnswer('followers', 200, { errors: [type('not-authorized-for-resource')] })).toMatchObject({ ok: false, code: 'private' });
  expect(readAnswer('followers', 200, { meta: { result_count: 0 } })).toMatchObject({ ok: true, users: [], next: null });
});

it('keeps everything X says about a profile, and asks for nothing that is paid apart', () => {
  const data = {
    ...USER, description: 'see https://t.co/a', url: 'https://t.co/b', location: ' Invented ', verified: true, verified_type: 'blue', profile_banner_url: 'https://pbs.twimg.com/b',
    entities: { url: { urls: [{ url: 'https://t.co/b', expanded_url: 'https://shop.example/$&' }] }, description: { urls: [{ url: 'https://t.co/a', expanded_url: 'https://a.example' }] } },
    public_metrics: { followers_count: 1, following_count: 2, post_count: 3, listed_count: 4, like_count: 5, media_count: 6 },
  };
  const { users } = readAnswer('user', 200, { data }, {});
  expect(users[0]).toMatchObject({ bio: 'see https://a.example', posts: 3, extra: { likes: 5, media: 6, listed: 4, verifiedFollowers: null, location: 'Invented', link: 'https://shop.example/$&', verified: 'blue', identity: false } });
  for (const q of [{ op: 'user', id: '1' }, { op: 'followers', id: '1', max: 5 }, { op: 'reposts', id: '1', max: 5 }]) expect(requestUrl(q)).not.toMatch(/expansions|tweet\.fields|post\.fields/);
});

it('asks for who a profile follows with the same checks', () => {
  expect(requestUrl({ op: 'following', id: '1', max: 20, token: 'abc' })).toMatch(/^https:\/\/api\.x\.com\/2\/users\/1\/following\?.*max_results=20&pagination_token=abc$/);
  for (const q of [{ op: 'following', id: '1/x', max: 5 }, { op: 'following', id: '1', max: 51 }, { op: 'following', id: '1', max: 5, token: 'a&b' }]) expect(requestUrl(q)).toBe(null);
});

it('asks for tweets and counts with the same checks, and never brings back what a tweet says', () => {
  const url = (q) => { const u = requestUrl(q); return u && new URL(u); };
  const query = (q) => url(q)?.searchParams.get('query');
  expect(url({ op: 'tweets', id: '7', max: 20 }).pathname).toBe('/2/users/7/tweets');
  expect(url({ op: 'tweets', id: '7', max: 20 }).searchParams.has('expansions')).toBe(false);
  for (const q of [{ id: '7', max: 4 }, { id: '7', max: 51 }, { id: '7/x', max: 20 }]) expect(requestUrl({ op: 'tweets', ...q })).toBe(null);
  expect(query({ op: 'count', username: 'invented' })).toBe('from:invented');
  expect(query({ op: 'count', topic: { kind: 'tag', text: 'niñez_2030' } })).toBe('#niñez_2030');
  expect(query({ op: 'count', topic: { kind: 'link', text: 'shop.example/a' } })).toBe('url:"shop.example/a"');
  expect(query({ op: 'search', max: 10, topic: { kind: 'phrase', text: 'from:someone OR hi' } })).toBe('"from:someone OR hi"');
  for (const topic of [{ kind: 'tag', text: 'a OR b' }, { kind: 'link', text: 'a.b" OR x' }, { kind: 'phrase', text: 'a" OR from:b "' }, { kind: 'other', text: 'hello' }, null]) expect(requestUrl({ op: 'search', max: 10, topic })).toBe(null);
  expect(requestUrl({ op: 'count', username: 'a OR b' })).toBe(null);

  const body = { data: [
    { id: '1', text: 'RT @Someone: a secret', created_at: '2027-01-01T00:00:00Z', author_id: '9', referenced_tweets: [{ type: 'retweeted', id: '5' }], entities: { hashtags: [{ tag: 'Wow' }], urls: [{ expanded_url: 'https://x.com/Someone/status/5/photo/1' }, { expanded_url: 'https://shop.example/a?b=1' }] } },
    { id: '2', text: '@Other a secret', created_at: '2027-01-01T01:00:00Z', referenced_tweets: [{ type: 'replied_to', id: '6' }] },
    { id: '3', text: 'a secret https://t.co/x', created_at: '2027-01-01T02:00:00Z', referenced_tweets: [{ type: 'quoted', id: '8' }], entities: { urls: [{ expanded_url: 'https://twitter.com/Third/status/8' }] } },
    { id: '4', text: 'a secret', created_at: '2027-01-01T03:00:00Z' },
  ], includes: { users: [{ id: '9', username: 'invented' }] } };
  const answer = readAnswer('search', 200, body, null);
  expect(JSON.stringify(answer)).not.toContain('secret');
  expect(answer.users.map((u) => u.id)).toEqual(['9']);
  expect(answer.tweets.map((x) => [x.kind, x.to, x.links])).toEqual([['repost', 'Someone', ['https://shop.example/a?b=1']], ['reply', 'Other', []], ['quote', 'Third', []], ['post', undefined, []]]);
  expect(readAnswer('count', 200, { data: [{ start: '2027-01-01T00:00:00Z', end: 'x', tweet_count: 3 }], meta: {} }, null).buckets).toEqual([{ start: '2027-01-01T00:00:00Z', count: 3 }]);
});
