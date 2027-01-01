// The only things this app can ask X (read access with the person's keys, one profile,
// a page of followers or of who it follows, a page of who reposted a post and when, tweets of
// a profile or that mention it, the lists it is in, the members of a list or an organization, how many
// tweets there were, who tweeted some words or answered a post, and profiles found by a word), and how its answers are read.
// Nothing here writes to X, and nothing is logged.

const API = 'https://api.x.com/2';
// Everything public X tells about a profile. The price is per profile, not per field.
// Expansions are left out on purpose: they bring posts, which are paid apart.
const FIELDS = 'created_at,description,entities,is_identity_verified,location,parody,profile_banner_url,profile_image_url,protected,public_metrics,url,verified,verified_followers_count,verified_type';
// Without expansions X charges only the tweets.
const TWEET_FIELDS = 'author_id,created_at,entities,referenced_tweets';
export const MAX_FOLLOWERS = 50;
const KEY = /^[A-Za-z0-9_-]{8,200}$/;
const BEARER = /^[\x21-\x7e]{20,1000}$/;

/** The request for an allowed question: { url, init }, { problem: 'bad-credentials' }, or null if it isn't allowed. */
export function buildRequest(q) {
  if (q?.op === 'connect') {
    if (typeof q.key !== 'string' || typeof q.secret !== 'string' || !KEY.test(q.key) || !KEY.test(q.secret)) return { problem: 'bad-credentials' };
    return {
      url: 'https://api.x.com/oauth2/token',
      init: {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${q.key}:${q.secret}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: 'grant_type=client_credentials',
      },
    };
  }
  const url = requestUrl(q);
  if (!url) return null;
  if (typeof q.bearer !== 'string' || !BEARER.test(q.bearer)) return { problem: 'bad-credentials' };
  return { url, init: { headers: { Authorization: `Bearer ${q.bearer}` } } };
}

/** Checks a question from the page. Returns the address to ask, or null if it isn't one of the allowed ones. */
export function requestUrl(q) {
  if (!q || typeof q !== 'object') return null;
  if (q.op === 'user') {
    // By id for a profile already in the project: usernames change hands.
    if (q.id !== undefined) return typeof q.id === 'string' && /^\d{1,25}$/.test(q.id) ? `${API}/users/${q.id}?${new URLSearchParams({ 'user.fields': FIELDS })}` : null;
    if (typeof q.username !== 'string' || !/^[A-Za-z0-9_]{1,15}$/.test(q.username)) return null;
    return `${API}/users/by/username/${q.username}?${new URLSearchParams({ 'user.fields': FIELDS })}`;
  }
  if (q.op === 'followers') return pageUrl(q, (id) => `users/${id}/followers`);
  if (q.op === 'following') return pageUrl(q, (id) => `users/${id}/following`);
  if (q.op === 'reposts') return pageUrl(q, (id) => `tweets/${id}/retweeted_by`);
  // The hour of each repost, without the people: the page already has them.
  if (q.op === 'times') return pageUrl(q, (id) => `tweets/${id}/retweets`, { 'tweet.fields': TWEET_FIELDS });
  if (q.op === 'lists') return pageUrl(q, (id) => `users/${id}/list_memberships`, { 'list.fields': 'member_count' });
  if (q.op === 'members') return pageUrl(q, (id) => `lists/${id}/members`);
  if (q.op === 'affiliates') return pageUrl(q, (id) => `users/${id}/affiliates`);
  if (q.op === 'found') return typeof q.words === 'string' && /^[\p{L}\p{M}\p{N}_ ]{2,50}$/u.test(q.words) ? pageUrl({ ...q, id: '0' }, () => 'users/search', { 'user.fields': FIELDS, query: q.words.trim() }, 'next_token') : null;
  if (q.op === 'count') {
    const query = q.topic === undefined ? (typeof q.username === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(q.username) ? `from:${q.username}` : null) : topicQuery(q.topic);
    return query && `${API}/tweets/counts/recent?${new URLSearchParams({ query, granularity: 'hour' })}`;
  }
  // In the last two the profiles are wanted too, and the page counted them in the cost.
  const people = { expansions: 'author_id', 'user.fields': FIELDS };
  if (q.op === 'tweets') return tweetsUrl(q, 5, 'tweets', {});
  if (q.op === 'mentions') return tweetsUrl(q, 5, 'mentions', people);
  if (q.op === 'search') {
    const query = q.conversation === undefined ? topicQuery(q.topic) : isId(q.conversation) ? `conversation_id:${q.conversation} is:reply` : null;
    return query && tweetsUrl({ ...q, id: '0' }, 10, null, { query, ...people });
  }
  return null;
}

const isId = (v) => typeof v === 'string' && /^\d{1,25}$/.test(v);

/** Tweets of someone, or from a search. Only newer or older ones than one the page has, so none is paid for twice. */
function tweetsUrl(q, least, list, more) {
  if (!isId(q.id) || !Number.isInteger(q.max) || q.max < least || q.max > MAX_FOLLOWERS) return null;
  const params = new URLSearchParams({ max_results: String(q.max), 'tweet.fields': TWEET_FIELDS, ...more });
  for (const [name, id] of [['since_id', q.since], ['until_id', q.until]]) {
    if (id === undefined) continue;
    if (!isId(id)) return null;
    params.set(name, id);
  }
  return `${API}/${list ? `users/${q.id}/${list}` : 'tweets/search/recent'}?${params}`;
}

/** What to look for, in X's words. Always one hashtag, one link or one phrase in quotes: nothing in it can add another condition. */
function topicQuery(topic) {
  const words = topic?.text;
  if (typeof words !== 'string') return null;
  if (topic.kind === 'tag') return /^[\p{L}\p{M}\p{N}_]{1,100}$/u.test(words) ? `#${words}` : null;
  if (topic.kind === 'link') return /^[^\s"\\\p{Cc}]{4,200}$/u.test(words) ? `url:"${words}"` : null;
  if (topic.kind === 'phrase') return /^[^"\\\p{Cc}]{3,120}$/u.test(words) ? `"${words}"` : null;
  return null;
}

/** A page of people: of someone's followers, of those it follows, or of who reposted a post. */
function pageUrl(q, path, fields = { 'user.fields': FIELDS }, place = 'pagination_token') {
  if (typeof q.id !== 'string' || !/^\d{1,25}$/.test(q.id)) return null;
  if (!Number.isInteger(q.max) || q.max < 1 || q.max > MAX_FOLLOWERS) return null;
  const params = new URLSearchParams({ ...fields, max_results: String(q.max) });
  if (q.token !== undefined && q.token !== null) {
    if (typeof q.token !== 'string' || !/^[A-Za-z0-9]{1,500}$/.test(q.token)) return null;
    params.set(place, q.token);
  }
  return `${API}/${path(q.id)}?${params}`;
}

const text = (v) => (typeof v === 'string' ? v : '');
const number = (v) => (typeof v === 'number' ? v : null);

/** Puts the real address where X wrote its short t.co one. */
function longLinks(value, urls) {
  for (const x of Array.isArray(urls) ? urls : []) if (text(x?.url) && text(x?.expanded_url)) value = value.replace(x.url, () => x.expanded_url);
  return value;
}

export function readUser(u) {
  if (!u || typeof u.id !== 'string' || typeof u.username !== 'string') return null;
  const m = u.public_metrics ?? {};
  return {
    id: u.id,
    username: u.username,
    name: text(u.name) || u.username,
    bio: longLinks(text(u.description), u.entities?.description?.urls),
    photo: text(u.profile_image_url),
    createdAt: text(u.created_at) || null,
    followers: number(m.followers_count),
    following: number(m.following_count),
    // X's documentation uses both names.
    posts: number(m.tweet_count) ?? number(m.post_count),
    protected: u.protected === true,
    extra: {
      likes: number(m.like_count),
      media: number(m.media_count),
      listed: number(m.listed_count),
      verifiedFollowers: number(u.verified_followers_count),
      location: text(u.location).trim(),
      link: longLinks(text(u.url), u.entities?.url?.urls),
      banner: text(u.profile_banner_url),
      verified: u.verified === true ? text(u.verified_type) || 'yes' : '',
      identity: u.is_identity_verified === true,
      parody: u.parody === true,
    },
  };
}

/** What a tweet was, when, and what it pointed to. What it says stays here: it never reaches the page. */
export function readTweet(x) {
  if (!x || typeof x.id !== 'string' || !text(x.created_at)) return null;
  const names = (list, key) => (Array.isArray(list) ? list : []).map((e) => text(e?.[key])).filter(Boolean);
  const types = names(x.referenced_tweets ?? x.referenced_posts, 'type');
  const mentions = names(x.entities?.mentions, 'username');
  const all = (Array.isArray(x.entities?.urls) ? x.entities.urls : []).map((u) => text(u?.unwound_url) || text(u?.expanded_url)).filter(Boolean);
  const own = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,20})\/status\//i;
  const reposted = types.some((v) => v === 'retweeted' || v === 'reposted');
  const kind = reposted ? 'repost' : types.includes('replied_to') ? 'reply' : types.includes('quoted') ? 'quote' : 'post';
  const to = reposted
    ? (/^RT @([A-Za-z0-9_]{1,20}):/.exec(text(x.text))?.[1] ?? mentions[0])
    : kind === 'reply' ? /^@([A-Za-z0-9_]{1,20})/.exec(text(x.text))?.[1]
    : kind === 'quote' ? all.map((u) => own.exec(u)?.[1]).findLast(Boolean) : undefined;
  return {
    id: x.id,
    at: x.created_at,
    kind,
    ...(to ? { to } : {}),
    tags: [...new Set(names(x.entities?.hashtags, 'tag'))],
    // Its own pictures and the quoted tweet come as links to X: they aren't links it shared.
    links: [...new Set(all.filter((u) => !own.test(u)))],
    ...(text(x.author_id) ? { author: x.author_id } : {}),
  };
}

/** X's limit headers. Times in ms since 1970. */
export function readLimit(headers, now = Date.now()) {
  const get = (name) => {
    const v = headers.get(name);
    return v !== null && /^\d+$/.test(v) ? Number(v) : null;
  };
  const retry = get('retry-after');
  const reset = get('x-rate-limit-reset');
  return {
    remaining: get('x-rate-limit-remaining'),
    resetAt: retry !== null ? now + retry * 1000 : reset !== null ? reset * 1000 : null,
  };
}

/** What went wrong, as a short code the page turns into plain words. X's own text is never passed on. */
export function errorCode(status, body) {
  const problem = body?.errors?.[0] ?? body ?? {};
  const type = `${text(body?.type)} ${text(problem.type)}`;
  const words = `${text(body?.title)} ${text(body?.detail)} ${text(problem.title)} ${text(problem.detail)} ${text(body?.reason)}`.toLowerCase();
  if (status === 402 || type.includes('credits-depleted')) return 'no-credits';
  if (type.includes('usage-capped')) return 'usage-capped';
  if (status === 429) return 'too-many';
  if (status === 401) return 'bad-credentials';
  if (words.includes('ip not allowed')) return 'ip-blocked';
  if (words.includes('suspended')) return 'suspended';
  if (type.includes('not-authorized-for-resource')) return 'private';
  if (status === 403) return 'no-access';
  if (status === 404 || type.includes('resource-not-found')) return 'not-found';
  if (status === 400) return 'bad-request';
  if (status >= 500) return 'x-down';
  return 'unknown';
}

/** X's answer, reduced to what the page needs. */
export function readAnswer(op, status, body, limit) {
  // Wrong keys come back as 403 here, not 401.
  if (op === 'connect' && (status === 400 || status === 403)) return { ok: false, code: 'bad-credentials', limit };
  if (status !== 200 || !body) return { ok: false, code: errorCode(status, body), limit };
  if (op === 'connect') {
    const ok = body.token_type === 'bearer' && typeof body.access_token === 'string';
    return ok ? { ok: true, bearer: body.access_token, limit } : { ok: false, code: 'unknown', limit };
  }
  const failed = Array.isArray(body.errors) && body.errors.length > 0;
  if (op === 'user') {
    const user = readUser(body.data);
    return user ? { ok: true, users: [user], next: null, limit } : { ok: false, code: errorCode(status, body), limit };
  }
  if (!Array.isArray(body.data) && failed) return { ok: false, code: errorCode(status, body), limit };
  const data = Array.isArray(body.data) ? body.data : [];
  if (op === 'count') return { ok: true, buckets: data.filter((x) => text(x?.start) && number(x.tweet_count ?? x.post_count) !== null).map((x) => ({ start: x.start, count: x.tweet_count ?? x.post_count })), limit };
  const next = text(body.meta?.next_token) || null;
  if (op === 'lists') return { ok: true, lists: data.filter((x) => text(x?.id)).map((x) => ({ id: x.id, name: text(x.name), members: number(x.member_count) })), next, limit };
  if (op === 'tweets' || op === 'mentions' || op === 'search' || op === 'times') {
    const tweets = data.map(readTweet).filter(Boolean);
    const people = op === 'search' || op === 'mentions' ? (Array.isArray(body.includes?.users) ? body.includes.users : []).map(readUser).filter(Boolean) : [];
    return { ok: true, tweets, users: people, next, limit };
  }
  const users = data.map(readUser).filter(Boolean);
  return { ok: true, users, next, limit };
}
