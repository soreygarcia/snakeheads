import { cleanSettings, followKey, type Category, type Follow, type FollowerPage, type Past, type Post, type Profile, type Project, type Settings, type Side, type XUser } from './model';

export function emptyProject(settings?: Partial<Settings>): Project {
  return { title: '', head: null, settings: cleanSettings(settings), categories: [], profiles: [], follows: [], posts: [], topics: [], spending: [] };
}

export interface MergeResult {
  added: string[];
  /** Already in the map: these are the ones that reveal a shared audience. */
  known: string[];
  newFollows: number;
}

const MAX_PAST = 40;

/** Before new numbers replace the old ones, keep the old ones: they were paid for, and show what changed. */
function rememberPast(old: Profile, user: XUser, now: string): void {
  const was: Past = { at: old.fetchedAt, username: old.username, name: old.name, followers: old.followers, following: old.following, posts: old.posts, likes: old.extra?.likes ?? null };
  const is: Past = { ...was, username: user.username, name: user.name, followers: user.followers, following: user.following, posts: user.posts, likes: user.extra?.likes ?? null };
  const keys = Object.keys(was) as (keyof Past)[];
  // The same numbers a day later are worth keeping too: nothing happened meanwhile.
  const later = Date.parse(now) - Date.parse(old.fetchedAt) >= 86_400_000;
  if (later || keys.some((k) => was[k] !== null && was[k] !== is[k])) old.past = [...(old.past ?? []), was].slice(-MAX_PAST);
}

/**
 * Put profiles from X in the project. One already there is refreshed, never
 * repeated, and keeps its categories, notes and how far its followers were read.
 */
export function mergeUsers(project: Project, users: XUser[], now: string): MergeResult {
  const byId = new Map(project.profiles.map((p) => [p.id, p]));
  const result: MergeResult = { added: [], known: [], newFollows: 0 };
  const seen = new Set<string>();
  for (const user of users) {
    if (seen.has(user.id)) continue;
    seen.add(user.id);
    const old = byId.get(user.id);
    if (old) {
      rememberPast(old, user, now);
      Object.assign(old, user, { fetchedAt: now });
      result.known.push(user.id);
    } else {
      const profile: Profile = { ...user, fetchedAt: now, lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: { state: 'none' } };
      project.profiles.push(profile);
      byId.set(user.id, profile);
      result.added.push(user.id);
    }
  }
  return result;
}

/** A profile the person asked X for by itself. */
export function mergeLookup(project: Project, users: XUser[], now: string): MergeResult {
  const result = mergeUsers(project, users, now);
  for (const p of project.profiles) if (users.some((u) => u.id === p.id)) p.lookedUpAt = now;
  return result;
}

/** Add a page of one of the lists of `about`: who follows it, or who it follows. Each one is merged and joined to it. */
export function mergeSide(project: Project, about: string, side: Side, users: XUser[], next: string | null, now: string): MergeResult {
  const result = mergeUsers(project, users, now);
  const known = new Map(project.follows.map((f) => [followKey(f.source, f.target), f]));
  /** Replaced by what X says now. */
  const old = new Set<Follow>();
  const fresh: Follow[] = [];
  for (const { id } of users) {
    if (id === about) continue;
    const follow: Follow = side === 'followers' ? { source: id, target: about } : { source: about, target: id, via: 'following' };
    const key = followKey(follow.source, follow.target);
    const had = known.get(key);
    // One noted by hand that X now confirms is X's from here on. One known from the other
    // list takes its place among the followers, whose order is X's.
    if (had && !had.manual && !(side === 'followers' && had.via)) continue;
    if (had) old.add(had);
    known.set(key, follow);
    fresh.push(follow);
    if (!had || had.manual) result.newFollows++;
  }
  project.follows = [...project.follows.filter((f) => !old.has(f)), ...fresh];
  const profile = project.profiles.find((p) => p.id === about);
  const page: FollowerPage = next ? { state: 'more', token: next } : { state: 'done' };
  if (profile) Object.assign(profile, side === 'followers' ? { page, followersAt: now } : { followingPage: page, followingAt: now });
  return result;
}

export const mergeFollowers = (project: Project, target: string, users: XUser[], next: string | null, now: string): MergeResult => mergeSide(project, target, 'followers', users, next, now);

/** How many of one of its lists X already gave. */
export const broughtOf = (project: Project, id: string, side: Side): number =>
  project.follows.filter((f) => !f.manual && (side === 'followers' ? f.target === id && !f.via : f.source === id && f.via)).length;

/** Start reading one of its lists again from the beginning. */
export function restart(p: Profile, side: Side): void {
  if (side === 'followers') p.page = { state: 'none' };
  else p.followingPage = { state: 'none' };
}

/** Connections the person saw by themselves. Returns how many were new: what X said is never touched. */
export function noteFollows(project: Project, pairs: [source: string, target: string][]): number {
  const known = new Set(project.follows.map((f) => followKey(f.source, f.target)));
  const have = new Set(project.profiles.map((p) => p.id));
  let added = 0;
  for (const [source, target] of pairs) {
    const key = followKey(source, target);
    if (source === target || known.has(key) || !have.has(source) || !have.has(target)) continue;
    known.add(key);
    project.follows.push({ source, target, manual: true });
    added++;
  }
  return added;
}

/** Take back a connection noted by hand. One from X stays. */
export function removeNoted(project: Project, source: string, target: string): void {
  project.follows = project.follows.filter((f) => !(f.manual && f.source === source && f.target === target));
}

/** Add a page of the people who reposted a post, which is added too if it's new. */
export function mergeReposts(project: Project, target: Pick<Post, 'id' | 'author'>, users: XUser[], next: string | null, now: string): MergeResult {
  const result = mergeUsers(project, users, now);
  let post = project.posts.find((x) => x.id === target.id);
  if (!post) project.posts.push((post = { ...target, name: '', people: [], repostsAt: now, page: { state: 'none' } }));
  post.people = [...new Set([...post.people, ...users.map((u) => u.id)])];
  post.repostsAt = now;
  // An empty page is the end, even when X offers another one.
  post.page = next && users.length ? { state: 'more', token: next } : { state: 'done' };
  return result;
}

/** Reads the link of a post: x.com/name/status/123. */
export function parsePostLink(input: string, longest = 15): Pick<Post, 'id' | 'author'> | null {
  const m = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/(i\/web|[A-Za-z0-9_]{1,20})\/status(?:es)?\/(\d{1,25})(?:[/?#].*)?$/i.exec(input.trim());
  if (m && m[1].length > longest) return null;
  return m && { id: m[2], author: /^i(\/web)?$/i.test(m[1]) ? '' : m[1] };
}

/**
 * A new project that starts from a profile of this one, with everything already
 * paid for that leads to it: its followers, their followers that were read, and so on.
 */
export function projectFrom(project: Project, head: string, settings: Settings): Project {
  const kept = new Set([head]);
  const leaves = new Set<string>();
  for (const id of kept) for (const f of project.follows) if (f.target === id) kept.add(f.source);
  // And who they follow, when that was paid for: only those, not what leads to them.
  for (const f of project.follows) if (f.via && kept.has(f.source)) leaves.add(f.target);
  for (const id of leaves) kept.add(id);
  // The posts of the new head come too, with everyone read from them.
  const name = project.profiles.find((p) => p.id === head)?.username.toLowerCase();
  const posts = project.posts.filter((x) => x.author.toLowerCase() === name);
  for (const x of posts) for (const id of x.people) kept.add(id);
  const profiles = project.profiles.filter((p) => kept.has(p.id));
  return structuredClone({
    ...(project.example ? { example: project.example } : {}),
    title: `@${profiles.find((p) => p.id === head)?.username ?? ''}`,
    head,
    settings,
    categories: project.categories,
    profiles,
    follows: project.follows.filter((f) => kept.has(f.source) && kept.has(f.target)),
    posts,
    topics: project.topics
      .map((x) => ({ ...x, uses: x.uses.filter((u) => kept.has(u.author)), ...(x.people ? { people: x.people.filter((id) => kept.has(id)) } : {}) }))
      .filter((x) => x.counts || x.uses.length || x.people?.length),
    // That was paid in the other project, and is in its history.
    spending: [],
  });
}

/** Remove everything held about a profile. */
export function removeProfile(project: Project, id: string): void {
  project.profiles = project.profiles.filter((p) => p.id !== id);
  project.follows = project.follows.filter((f) => f.source !== id && f.target !== id);
  for (const x of project.posts) x.people = x.people.filter((p) => p !== id);
  for (const x of project.topics) {
    x.uses = x.uses.filter((u) => u.author !== id);
    if (x.people) x.people = x.people.filter((p) => p !== id);
  }
  for (const x of project.posts) if (x.times) delete x.times[id];
  project.topics = project.topics.filter((x) => (x.counts || x.uses.length || x.people?.length) && !(x.text === id && (x.kind === 'mentions' || x.kind === 'affiliates')));
  // What it cost stays; who it was about doesn't.
  for (const x of project.spending) if (x.about === id && !['reposts', 'times', 'replies', 'count', 'people', 'members', 'found'].includes(x.kind)) delete x.about;
  if (project.head === id) project.head = project.profiles[0]?.id ?? null;
}

export function findByUsername(project: Project, username: string): Profile | undefined {
  const wanted = username.toLowerCase();
  return project.profiles.find((p) => p.username.toLowerCase() === wanted);
}

/** Accepts "user", "@user" or a link to the profile. Null when it can't be a username. */
export function parseUsername(input: string, longest = 15): string | null {
  const text = input.trim().replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9_]+$/.test(text) && text.length <= longest ? text : null;
}

/** A text cut where it names accounts (@name) or has hashtags, to make each one a way to go there. Addresses like me@mail.com aren't names, nor is #1 a hashtag. */
export function splitMentions(text: string, longest = 15): { text: string; username?: string; tag?: string }[] {
  const parts: { text: string; username?: string; tag?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_@#/.])@([A-Za-z0-9_]{1,20})(?![\p{L}\p{N}_@])|(?<![\p{L}\p{N}_@#&/])#((?!\p{N}+(?![\p{L}\p{M}\p{N}_]))[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*)/gu)) {
    const [, username, tag] = m;
    if (username?.length > longest) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push(tag ? { text: m[0], tag } : { text: m[0], username });
    at = m.index + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** Replace the categories; profiles lose only the deleted ones. */
export function replaceCategories(project: Project, categories: Category[]): void {
  project.categories = categories;
  const ids = new Set(categories.map((c) => c.id));
  for (const p of project.profiles) p.categories = p.categories.filter((id) => ids.has(id));
}

export const newId = (): string => crypto.randomUUID();

/** Name and usernames that search looks through, ranked: usernames and names first, then biography, notes, location, link and earlier usernames. */
export function searchProfiles(profiles: Profile[], query: string, limit = 50): Profile[] {
  const q = foldText(query.trim().replace(/^@/, ''));
  if (!q) return [];
  const hits: { p: Profile; score: number }[] = [];
  for (const p of profiles) {
    let score = 0;
    for (const text of [foldText(p.username), foldText(p.name)]) {
      score = Math.max(score, text === q ? 100 : text.startsWith(q) ? 80 : text.includes(q) ? 50 : 0);
    }
    if (!score && [p.bio, p.notes, p.extra?.location ?? '', p.extra?.link ?? '', ...(p.past ?? []).map((x) => x.username)].some((text) => foldText(text).includes(q))) score = 15;
    if (score) hits.push({ p, score });
  }
  hits.sort((a, b) => b.score - a.score || a.p.username.localeCompare(b.p.username));
  return hits.slice(0, limit).map((h) => h.p);
}

/** Lower-case, accent-free text for forgiving matching. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
