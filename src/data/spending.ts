import type { Project, Spend, SpendKind } from './model';

export const SPEND_KINDS: SpendKind[] = ['followers', 'following', 'reposts', 'user', 'rhythm', 'tweets', 'mentions', 'lists', 'affiliates', 'times', 'replies', 'count', 'people', 'members', 'found', 'other'];

/**
 * For files from before the history was kept: what their dates show was asked for.
 * Everything that came in one answer has the same date. Data replaced within a day
 * left no trace, so the real spending can be more.
 */
export function estimateSpending(project: Pick<Project, 'profiles' | 'posts' | 'follows' | 'settings'>): Spend[] {
  const answers = new Map<string, Set<string>>();
  const came = (at: string | null, id: string) => {
    if (!at || !Date.parse(at)) return;
    if (!answers.has(at)) answers.set(at, new Set());
    answers.get(at)!.add(id);
  };
  const followers = new Map<string, string>();
  const following = new Map<string, string>();
  const lookups = new Map<string, string>();
  for (const p of project.profiles) {
    came(p.fetchedAt, p.id);
    came(p.lookedUpAt, p.id);
    for (const past of p.past ?? []) came(past.at, p.id);
    if (p.followersAt) followers.set(p.followersAt, p.id);
    if (p.followingAt) following.set(p.followingAt, p.id);
    if (p.lookedUpAt) lookups.set(p.lookedUpAt, p.id);
  }
  const reposts = new Map(project.posts.map((x) => [x.repostsAt, x.id]));
  const follows = new Map<string, Set<string>>();
  const followed = new Map<string, Set<string>>();
  for (const f of project.follows) {
    if (f.manual) continue;
    const [lists, of, one] = f.via ? [followed, f.target, f.source] : [follows, f.source, f.target];
    if (!lists.has(of)) lists.set(of, new Set());
    lists.get(of)!.add(one);
  }
  /** The one account whose list all of them are in: earlier pages of a list keep no date of their own. */
  const common = (lists: Map<string, Set<string>>, ids: string[]): string | undefined => {
    if (ids.length < 2) return undefined;
    const shared = [...(lists.get(ids[0]) ?? [])].filter((one) => ids.every((id) => lists.get(id)?.has(one)));
    return shared.length === 1 ? shared[0] : undefined;
  };
  return [...answers]
    .map(([at, set]): Spend => {
      const ids = [...set];
      const found = ([['reposts', reposts.get(at)], ['followers', followers.get(at)], ['following', following.get(at)], ['user', lookups.get(at)], ['followers', common(follows, ids)], ['following', common(followed, ids)]] as [SpendKind, string | undefined][]).find(([, about]) => about);
      return { at, kind: found?.[0] ?? 'other', profiles: ids.length, usd: ids.length * project.settings.pricePerProfile, ...(found ? { about: found[1] } : {}), guess: true };
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export interface Sum {
  requests: number;
  profiles: number;
  posts: number;
  lists: number;
  usd: number;
}

export const sumOf = (list: Spend[]): Sum => ({
  requests: list.length,
  profiles: list.reduce((n, x) => n + x.profiles, 0),
  posts: list.reduce((n, x) => n + (x.posts ?? 0), 0),
  lists: list.reduce((n, x) => n + (x.lists ?? 0), 0),
  usd: list.reduce((n, x) => n + x.usd, 0),
});

/** Only the kinds that were used, always in the same order. */
export const byKind = (list: Spend[]): { kind: SpendKind; sum: Sum }[] =>
  SPEND_KINDS.map((kind) => ({ kind, sum: sumOf(list.filter((x) => x.kind === kind)) })).filter((x) => x.sum.requests);

export interface Day {
  /** Year, month and day on this computer: 2027-01-31. */
  day: string;
  sum: Sum;
  /** Newest first. */
  spends: Spend[];
}

/** Newest first, by the calendar of this computer. */
export function byDay(list: Spend[]): Day[] {
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = new Map<string, Spend[]>();
  for (const x of [...list].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const d = new Date(x.at);
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    days.set(day, [...(days.get(day) ?? []), x]);
  }
  return [...days].map(([day, spends]) => ({ day, sum: sumOf(spends), spends }));
}
