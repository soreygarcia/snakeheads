// The only things this app can ask X (read access with the person's keys, one profile,
// a page of followers or of who it follows, and a page of who reposted a post), and how its answers are read.
// Nothing here writes to X, and nothing is logged.

const API = 'https://api.x.com/2';
// Everything public X tells about a profile. The price is per profile, not per field.
// Expansions are left out on purpose: they bring posts, which are paid apart.
const FIELDS = 'created_at,description,entities,is_identity_verified,location,parody,profile_banner_url,profile_image_url,protected,public_metrics,url,verified,verified_followers_count,verified_type';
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
  return null;
}

/** A page of people: of someone's followers, of those it follows, or of who reposted a post. */
function pageUrl(q, path) {
  if (typeof q.id !== 'string' || !/^\d{1,25}$/.test(q.id)) return null;
  if (!Number.isInteger(q.max) || q.max < 1 || q.max > MAX_FOLLOWERS) return null;
  const params = new URLSearchParams({ 'user.fields': FIELDS, max_results: String(q.max) });
  if (q.token !== undefined && q.token !== null) {
    if (typeof q.token !== 'string' || !/^[A-Za-z0-9]{1,500}$/.test(q.token)) return null;
    params.set('pagination_token', q.token);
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
  const users = (Array.isArray(body.data) ? body.data : []).map(readUser).filter(Boolean);
  return { ok: true, users, next: text(body.meta?.next_token) || null, limit };
}
