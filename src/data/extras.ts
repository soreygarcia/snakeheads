import type { Bill } from './gate';
import type { FollowerPage, HourCounts, Profile, Project, Settings, Topic, TopicKind, Tweet, Use, WordKind, XList, XUser } from './model';
import { foldText, mergeUsers, type MergeResult } from './project';

const HOUR = 3_600_000;
/** Three months of hours, or the latest tweets: enough to compare, and the file stays small. */
const MAX_HOURS = 24 * 92;
const MAX_TWEETS = 1000;

/** What the person can ask for besides the profile or the reposts. Each one is a request. */
export type ExtraKind = 'rhythm' | 'tweets' | 'mentions' | 'lists' | 'affiliates' | 'count' | 'people' | 'times' | 'replies';
/** In which dialog each one makes sense. */
export const FOR_PROFILE: ExtraKind[] = ['rhythm', 'tweets', 'mentions', 'lists', 'affiliates', 'count', 'people'];
export const FOR_POST: ExtraKind[] = ['times', 'replies'];
export const needsTopic = (kind: ExtraKind): boolean => kind === 'count' || kind === 'people';

/** How many each one asks for: X has its own least. */
export function howManyOf(kind: ExtraKind, s: Settings): number {
  const least: Partial<Record<ExtraKind, number>> = { rhythm: 1, count: 1, tweets: 5, mentions: 5, people: 10, replies: 10 };
  return kind === 'rhythm' || kind === 'count' ? 1 : Math.max(least[kind] ?? 1, s.perClick);
}

/** The most each one can cost. */
export function billOf(kind: ExtraKind, s: Settings): Bill {
  const n = howManyOf(kind, s);
  switch (kind) {
    case 'rhythm':
    case 'count':
      return { counts: 1 };
    case 'tweets':
    case 'times':
      return { posts: n };
    case 'lists':
      return { lists: n };
    case 'affiliates':
      return { profiles: n };
    default:
      return { posts: n, profiles: n };
  }
}

export type About = Pick<Topic, 'id' | 'kind' | 'text' | 'name'>;
const topicId = (kind: TopicKind, text: string) => `${kind}:${foldText(text)}`;
/** A topic by X's id of a profile, a post or a list, or by the word used to find profiles. */
export const aboutId = (kind: Exclude<TopicKind, WordKind>, text: string, name?: string): About => ({ id: topicId(kind, text), kind, text, ...(name ? { name } : {}) });

/** The same from a file, or null if it can't be right. */
export function aboutOf(kind: unknown, text: string): About | null {
  if (kind === 'found') return parseWords(text) ? aboutId('found', text) : null;
  if (kind === 'mentions' || kind === 'replies' || kind === 'list' || kind === 'affiliates') return /^\d{1,25}$/.test(text) ? aboutId(kind, text) : null;
  const about = parseTopic(kind === 'tag' ? `#${text}` : text);
  return about?.kind === kind ? about : null;
}

/** Words to find profiles by. */
export function parseWords(input: string): string | null {
  const words = input.trim().replace(/\s+/g, ' ');
  return /^[\p{L}\p{M}\p{N}_ ]{2,50}$/u.test(words) ? words : null;
}

/** A hashtag, a link or the exact words, as the person wrote it. Null: too short, or nothing X could look for. */
export function parseTopic(input: string): (About & { kind: WordKind }) | null {
  const text = input.trim().replace(/\s+/g, ' ');
  const tag = /^#([\p{L}\p{M}\p{N}_]{1,100})$/u.exec(text)?.[1];
  if (tag) return { id: topicId('tag', tag), kind: 'tag', text: tag };
  if (!text.includes(' ') && /^(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?:[/?#]\S*)?$/u.test(text)) {
    const link = shortLink(text);
    return link.length <= 200 && !/["\\]/.test(link) ? { id: topicId('link', link), kind: 'link', text: link } : null;
  }
  const phrase = text.replace(/["“”\\]/g, '').trim();
  return phrase.length >= 3 && phrase.length <= 120 && /[\p{L}\p{N}]/u.test(phrase) ? { id: topicId('phrase', phrase), kind: 'phrase', text: phrase } : null;
}
export const wordsOf = (x: { kind: WordKind; text: string }): string => (x.kind === 'tag' ? `#${x.text}` : x.kind === 'link' ? x.text : `“${x.text}”`);

/** The same address however it was shared: without protocol, www or what follows ? and #. */
export const shortLink = (link: string): string => link.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');

/** Tweets per hour, joined to those from earlier requests: they were paid for too. */
export function mergeCounts(old: HourCounts | undefined, buckets: { start: string; count: number }[], now: string): HourCounts {
  const byHour = new Map<number, number>();
  const first = old ? Math.floor(Date.parse(old.start) / HOUR) : 0;
  old?.hours.forEach((n, i) => n !== null && byHour.set(first + i, n));
  // The first and last hours X gives are cut short: the fullest count is the good one.
  for (const { start, count } of buckets) {
    const hour = Math.floor(Date.parse(start) / HOUR);
    if (Number.isFinite(hour)) byHour.set(hour, Math.max(count, byHour.get(hour) ?? 0));
  }
  if (!byHour.size) return { at: now, start: new Date(Math.floor(Date.parse(now) / HOUR) * HOUR).toISOString(), hours: [] };
  const last = Math.max(...byHour.keys());
  const from = Math.max(Math.min(...byHour.keys()), last - MAX_HOURS + 1);
  return { at: now, start: new Date(from * HOUR).toISOString(), hours: Array.from({ length: last - from + 1 }, (_, i) => byHour.get(from + i) ?? null) };
}

export function mergeRhythm(project: Project, id: string, buckets: { start: string; count: number }[], now: string): void {
  const p = project.profiles.find((x) => x.id === id);
  if (p) p.activity = mergeCounts(p.activity, buckets, now);
}

export function mergeTweets(project: Project, id: string, tweets: Tweet[], now: string): void {
  const p = project.profiles.find((x) => x.id === id);
  if (!p) return;
  const all = new Map([...(p.tweets ?? []), ...tweets].map((x) => [x.id, x]));
  p.tweets = [...all.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, MAX_TWEETS);
  p.tweetsAt = now;
}

function topicIn(project: Project, about: About): Topic {
  let topic = project.topics.find((x) => x.id === about.id);
  if (!topic) project.topics.push((topic = { id: about.id, kind: about.kind, text: about.text, ...(about.name ? { name: about.name } : {}), uses: [] }));
  return topic;
}

export function mergeTopicCount(project: Project, about: About, buckets: { start: string; count: number }[], now: string): void {
  const topic = topicIn(project, about);
  topic.counts = mergeCounts(topic.counts, buckets, now);
}

/** Those who tweeted it, loose unless they were already joined to someone. */
export function mergeTopicPeople(project: Project, about: About, uses: Use[], users: XUser[], now: string): MergeResult {
  const result = mergeUsers(project, users, now);
  const have = new Set(project.profiles.map((p) => p.id));
  const topic = topicIn(project, about);
  const all = new Map([...topic.uses, ...uses.filter((x) => have.has(x.author))].map((x) => [x.id, x]));
  topic.uses = [...all.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  topic.usesAt = now;
  return result;
}

/** A page of a group: of a list, of an organization, or found by a word. */
export function mergeGroup(project: Project, about: About, users: XUser[], next: string | null, now: string): MergeResult {
  const result = mergeUsers(project, users, now);
  const topic = topicIn(project, about);
  topic.people = [...new Set([...(topic.people ?? []), ...users.map((u) => u.id)])];
  topic.peopleAt = now;
  topic.page = pageAfter(next, users.length);
  return result;
}

export function mergeLists(project: Project, id: string, lists: XList[], next: string | null, now: string): void {
  const p = project.profiles.find((x) => x.id === id);
  if (!p) return;
  p.lists = [...new Map([...(p.lists ?? []), ...lists].map((x) => [x.id, x])).values()];
  p.listsAt = now;
  p.listsPage = pageAfter(next, lists.length);
}

export function mergeTimes(project: Project, postId: string, uses: { author: string; at: string }[], next: string | null, now: string): void {
  const post = project.posts.find((x) => x.id === postId);
  if (!post) return;
  post.times = { ...post.times, ...Object.fromEntries(uses.map((x) => [x.author, x.at])) };
  post.timesAt = now;
  post.timesPage = pageAfter(next, uses.length);
}

/** An empty page is the end, even when X offers another one. */
const pageAfter = (next: string | null, came: number): FollowerPage => (next && came ? { state: 'more', token: next } : { state: 'done' });

/** Ids of everyone in a topic. */
export const peopleOf = (x: Topic): string[] => [...new Set([...x.uses.map((u) => u.author), ...(x.people ?? [])])];

/** The newest and oldest tweets already here, to ask X only for what is missing. X's ids grow with time. */
export function edgesOf(list: { id: string }[]): { newest: string; oldest: string } | null {
  if (!list.length) return null;
  const ids = list.map((x) => BigInt(x.id));
  const [lo, hi] = ids.reduce(([a, b], x) => [x < a ? x : a, x > b ? x : b], [ids[0], ids[0]]);
  return { newest: String(hi), oldest: String(lo) };
}

/** Others in the project on each list. */
export function listsTogether(profiles: Profile[]): { list: XList; ids: string[] }[] {
  const all = new Map<string, { list: XList; ids: string[] }>();
  for (const p of profiles) for (const list of p.lists ?? []) {
    if (!all.has(list.id)) all.set(list.id, { list, ids: [] });
    all.get(list.id)!.ids.push(p.id);
  }
  return [...all.values()].sort((a, b) => b.ids.length - a.ids.length || a.list.name.localeCompare(b.list.name));
}

/** Whether X was asked for anything about what it posts. */
export const hasExtras = (p: Profile): boolean => !!p.activity || !!p.tweets || !!p.lists;
export const totalOf = (c: HourCounts): number => c.hours.reduce<number>((n, x) => n + (x ?? 0), 0);

/** The hour with the most, if there was any. */
export function peakOf(c: HourCounts): { at: number; count: number } | null {
  let best = -1;
  c.hours.forEach((n, i) => {
    if (n && n > (c.hours[best] ?? 0)) best = i;
  });
  return best < 0 ? null : { at: Date.parse(c.start) + best * HOUR, count: c.hours[best]! };
}

/** Tweets in each hour of the day on this computer's clock, from the counts or else from the tweets themselves. */
export function hoursOfDay(p: Profile): { hours: number[]; total: number } | null {
  const hours = Array<number>(24).fill(0);
  if (p.activity) {
    const start = Date.parse(p.activity.start);
    p.activity.hours.forEach((n, i) => n && (hours[new Date(start + i * HOUR).getHours()] += n));
  } else if (p.tweets) for (const x of p.tweets) hours[new Date(x.at).getHours()]++;
  else return null;
  return { hours, total: hours.reduce((a, b) => a + b, 0) };
}

export interface Repeated {
  name: string;
  /** Profiles that did it. */
  ids: string[];
  tweets: number;
}

function tally(profiles: Profile[], of: (x: Tweet) => string[], key: (name: string) => string): Repeated[] {
  const all = new Map<string, { name: string; ids: Set<string>; tweets: number }>();
  for (const p of profiles)
    for (const x of p.tweets ?? [])
      for (const name of new Set(of(x))) {
        const k = key(name);
        if (!all.has(k)) all.set(k, { name, ids: new Set(), tweets: 0 });
        const row = all.get(k)!;
        row.ids.add(p.id);
        row.tweets++;
      }
  return [...all.values()].map((x) => ({ ...x, ids: [...x.ids] })).sort((a, b) => b.ids.length - a.ids.length || b.tweets - a.tweets || a.name.localeCompare(b.name));
}

/** The accounts they repost, answer or quote, those shared by more of them first. */
export const amplified = (profiles: Profile[], kind: Tweet['kind'] | null = null): Repeated[] =>
  tally(profiles, (x) => (x.to && x.kind !== 'post' && (!kind || x.kind === kind) ? [x.to] : []), (name) => name.toLowerCase());

/** Hashtags or links used more than once, by one or by several of them. */
export const repeated = (profiles: Profile[], what: 'tags' | 'links'): Repeated[] =>
  tally(profiles, (x) => (what === 'tags' ? x.tags : x.links.map(shortLink)), foldText).filter((x) => x.tweets > 1);

/** What to suggest when looking for a hashtag or a link: those of its biography and its tweets. */
export function topicIdeas(p: Profile): string[] {
  const bio = [...p.bio.matchAll(/(?<![\p{L}\p{N}_&/#])#[\p{L}\p{M}\p{N}_]+/gu)].map((m) => m[0]);
  const used = [...repeated([p], 'tags').slice(0, 4).map((x) => `#${x.name}`), ...repeated([p], 'links').slice(0, 2).map((x) => x.name)];
  const link = p.extra?.link ? [shortLink(p.extra.link)] : [];
  const seen = new Set<string>();
  return [...bio, ...link, ...used].filter((x) => {
    const topic = parseTopic(x);
    return topic && !seen.has(topic.id) && !!seen.add(topic.id);
  }).slice(0, 6);
}

export interface Moment {
  author: string;
  at: string;
}

/** Three or more profiles within a minute, largest group first. None is in two groups. */
export function bursts(points: Moment[], window = 60_000, least = 3): { ids: string[]; at: string; seconds: number }[] {
  const sorted = [...points].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const time = (i: number) => Date.parse(sorted[i].at);
  const found: { ids: string[]; at: string; seconds: number }[] = [];
  for (let i = 0; i < sorted.length; ) {
    let end = i;
    while (end + 1 < sorted.length && time(end + 1) - time(i) <= window) end++;
    const ids = [...new Set(sorted.slice(i, end + 1).map((x) => x.author))];
    if (ids.length >= least) {
      found.push({ ids, at: sorted[i].at, seconds: Math.max(1, Math.round((time(end) - time(i)) / 1000)) });
      i = end + 1;
    } else i++;
  }
  return found.sort((a, b) => b.ids.length - a.ids.length);
}
