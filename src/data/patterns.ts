import type { Follow, Post, Profile, Project } from './model';

const DAY = 86_400_000;

/** Days the account had existed when X was asked. Null without a creation date. */
export function ageDays(p: Profile): number | null {
  return p.createdAt ? Math.max(1, (Date.parse(p.fetchedAt) - Date.parse(p.createdAt)) / DAY) : null;
}

/** Posts per day since the account was created: an average, not what it does today. */
export function postsPerDay(p: Profile): number | null {
  const age = ageDays(p);
  return age === null || p.posts === null ? null : p.posts / age;
}

/** Posts per day between the last two dates it came from X, at least a day apart. */
export function recentPerDay(p: Profile): number | null {
  const now = Date.parse(p.fetchedAt);
  const before = p.past?.filter((x) => now - Date.parse(x.at) >= DAY).at(-1);
  if (!before || before.posts === null || p.posts === null) return null;
  // Deleting posts can make the number go down.
  return Math.max(0, p.posts - before.posts) / ((now - Date.parse(before.at)) / DAY);
}

/** Hour of the day the account was created, in UTC, with minutes as a fraction. */
export function createdHour(p: Profile): number | null {
  if (!p.createdAt) return null;
  const d = new Date(p.createdAt);
  return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
}

/** How many accounts it follows for each one that follows it. */
export function followRatio(p: Profile): number | null {
  if (p.following === null || p.followers === null) return null;
  return p.following / Math.max(1, p.followers);
}

export type Relation = 'far-more' | 'more' | 'similar' | 'fewer';

/** Plain arithmetic between two numbers from X; it says nothing about who the account is. */
export function relationOf(p: Profile): Relation | null {
  const ratio = followRatio(p);
  if (ratio === null) return null;
  if (!p.following && !p.followers) return 'similar';
  return ratio >= 10 ? 'far-more' : ratio >= 2 ? 'more' : ratio > 0.5 ? 'similar' : 'fewer';
}

export type Lean = 'followed' | 'follows';
/** From how many accounts, and how many times more, the difference gets a color. */
export const LEAN_FROM = 100;
export const LEAN_TIMES = 10;

/** Whether far more accounts follow it than it follows, or the other way round. Small numbers say little and get none. */
export function leanOf(p: Profile): Lean | null {
  if (p.following === null || p.followers === null) return null;
  if (p.followers >= LEAN_FROM && p.followers >= LEAN_TIMES * p.following) return 'followed';
  if (p.following >= LEAN_FROM && p.following >= LEAN_TIMES * p.followers) return 'follows';
  return null;
}

export interface Filters {
  relation: Relation | null;
  minFollowers: number;
  starred: boolean;
  /** Id of a post or a topic: only those who reposted it, or are in it. */
  post: string | null;
  /** Ids of the profiles whose followers to see, together with them. None: everyone. */
  groups: string[];
  /** Only those whose tweets or rhythm were asked for. */
  extras: boolean;
}
export const noFilters = (): Filters => ({ relation: null, minFollowers: 0, starred: false, post: null, groups: [], extras: false });
export const hasFilters = (f: Filters): boolean => !!f.relation || f.minFollowers > 0 || f.starred || !!f.post || f.groups.length > 0 || f.extras;

/** The profiles the map was built from: the main one, those added by hand and those whose followers were asked for. */
export function startingPoints(project: Project): { id: string; name: string; count: number }[] {
  const near = membersOf(project.profiles, project.follows);
  const came = new Set<string>();
  // Noting a connection by hand doesn't change where a profile came from.
  for (const { source, target, manual, via } of project.follows) if (!manual) came.add(via ? target : source);
  return project.profiles
    // One asked for by itself that came in nobody's list was added by hand.
    .filter((p) => p.id === project.head || p.followersAt || p.followingAt || (p.lookedUpAt && !came.has(p.id)))
    .map((p) => ({ id: p.id, name: `@${p.username}`, count: (near.get(p.id)?.size ?? 0) + 1 }))
    .sort((a, b) => Number(b.id === project.head) - Number(a.id === project.head));
}

/** For each account, its followers and, if that list was asked for, who it follows. */
function membersOf(profiles: Profile[], follows: Follow[]): Map<string, Set<string>> {
  const asked = new Set(profiles.filter((p) => p.followingAt).map((p) => p.id));
  const near = new Map<string, Set<string>>();
  const add = (id: string, other: string) => void (near.get(id) ?? near.set(id, new Set()).get(id)!).add(other);
  for (const { source, target } of follows) {
    add(target, source);
    if (asked.has(source)) add(source, target);
  }
  return near;
}

/** Those the person wants to see. An unknown number of followers is kept: it isn't a low one. */
export function applyFilters(profiles: Profile[], f: Filters, posts: Pick<Post, 'id' | 'people'>[] = [], follows: Follow[] = []): Profile[] {
  const targets = new Set(f.groups);
  const near = targets.size ? membersOf(profiles, follows) : null;
  const members = near && new Set([...targets].flatMap((id) => [id, ...(near.get(id) ?? [])]));
  const post = f.post ? posts.find((x) => x.id === f.post) : undefined;
  const people = post && new Set(post.people);
  return profiles.filter((p) => (!members || members.has(p.id)) && (!people || people.has(p.id)) && (!f.relation || relationOf(p) === f.relation) && (p.followers === null || p.followers >= f.minFollowers) && (!f.starred || p.starred) && (!f.extras || !!p.activity || !!p.tweets || !!p.lists));
}

export type ChartId = 'created' | 'rhythm' | 'following' | 'likes' | 'shared' | 'hours' | 'recent' | 'media' | 'verified' | 'places' | 'arrival' | 'words' | 'traits' | 'alike' | 'groups' | 'gallery' | 'starred' | 'pending' | 'week' | 'clock' | 'amplified' | 'repeated' | 'topics' | 'lists' | 'times';
/** Those that place each profile by two of its numbers. The rest are lists, cards or small maps. */
const PLOTTED: ChartId[] = ['created', 'rhythm', 'following', 'likes', 'hours', 'recent', 'media', 'verified'];
export const isPlotted = (chart: ChartId): boolean => PLOTTED.includes(chart);

export interface Spot {
  id: string;
  x: number;
  y: number;
}

/** Room around zero, so accounts with none still have a place on a logarithmic axis. */
export const RATE_FLOOR = 0.01;
export const rateAxis = (v: number): number => Math.log10(v + RATE_FLOOR);
export const countAxis = (v: number): number => Math.log10(v + 1);
export const ageAxis = (days: number): number => Math.log10(days);

/** Where each profile goes, in axis units. Those without the data a chart needs are left out. */
export function spotsFor(chart: ChartId, profiles: Profile[]): Spot[] {
  const out: Spot[] = [];
  for (const p of profiles) {
    const age = ageDays(p);
    const rate = postsPerDay(p);
    if (chart === 'created') {
      if (p.createdAt) out.push({ id: p.id, x: Date.parse(p.createdAt), y: 0 });
    } else if (chart === 'rhythm') {
      if (age !== null && rate !== null) out.push({ id: p.id, x: ageAxis(age), y: rateAxis(rate) });
    } else if (chart === 'hours') {
      if (p.createdAt) out.push({ id: p.id, x: Date.parse(p.createdAt), y: createdHour(p)! });
    } else if (chart === 'recent') {
      const recent = recentPerDay(p);
      if (rate !== null && recent !== null) out.push({ id: p.id, x: rateAxis(rate), y: rateAxis(recent) });
    } else if (chart === 'likes' || chart === 'media' || chart === 'verified') {
      const x = chart === 'verified' ? p.followers : p.posts;
      const y = (chart === 'likes' ? p.extra?.likes : chart === 'media' ? p.extra?.media : p.extra?.verifiedFollowers) ?? null;
      if (x !== null && y !== null) out.push({ id: p.id, x: countAxis(x), y: countAxis(y) });
    } else if (!isPlotted(chart)) out.push({ id: p.id, x: 0, y: 0 });
    else if (p.following !== null && p.followers !== null) out.push({ id: p.id, x: countAxis(p.followers), y: countAxis(p.following) });
  }
  return out;
}

/**
 * Stack circles up from a line where they would overlap, so a burst of accounts
 * made around the same time becomes a visible pile. Returns each one's height.
 */
export function pile(xs: number[], r: number): number[] {
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const heights = new Array<number>(xs.length).fill(0);
  const placed: { x: number; y: number }[] = [];
  const gap = 2 * r + 1;
  for (const i of order) {
    const near = placed.filter((q) => xs[i] - q.x < gap);
    const options = [0, ...near.map((q) => q.y + Math.sqrt(gap * gap - (xs[i] - q.x) ** 2))].sort((a, b) => a - b);
    const y = options.find((o) => near.every((q) => (xs[i] - q.x) ** 2 + (o - q.y) ** 2 >= gap * gap - 0.01))!;
    heights[i] = y;
    placed.push({ x: xs[i], y });
  }
  return heights;
}

export type SortKey = 'username' | 'created' | 'rate' | 'following' | 'followers' | 'ratio' | 'links';

/** Sorted copy; profiles without the data go last either way. */
export function sortProfiles(profiles: Profile[], key: SortKey, down: boolean, links: (id: string) => number): Profile[] {
  const value = (p: Profile): number | string | null => {
    switch (key) {
      case 'username':
        return p.username.toLowerCase();
      case 'created':
        return p.createdAt ? Date.parse(p.createdAt) : null;
      case 'rate':
        return postsPerDay(p);
      case 'ratio':
        return followRatio(p);
      case 'links':
        return links(p.id);
      default:
        return p[key];
    }
  };
  return profiles
    .map((p) => ({ p, v: value(p) }))
    .sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? 0 : a.v === null ? 1 : -1;
      const order = typeof a.v === 'string' ? a.v.localeCompare(b.v as string) : a.v - (b.v as number);
      return (down ? -order : order) || a.p.username.localeCompare(b.p.username);
    })
    .map(({ p }) => p);
}
