import { isBox, seal, unseal, type Box } from './crypto';
import { cleanSettings, followKey, FORMAT, FORMAT_ENCRYPTED, FORMAT_VERSION, type Example, type Extra, type Follow, type FollowerPage, type HourCounts, type Past, type Post, type Profile, type Project, type Spend, type Topic, type Tweet, type XList, type TweetKind } from './model';
import { aboutOf } from './extras';
import { estimateSpending, SPEND_KINDS } from './spending';

/** The person's own X app keys (Consumer Key and Consumer Key Secret). */
/** The app's two keys or, when X gives an app no such keys, its Bearer Token. */
export type Credentials = { key: string; secret: string } | { bearer: string };

export interface SaveOptions {
  /** Include the credentials, always encrypted. */
  credentials?: Credentials | null;
  /** Encrypt everything, not only the credentials. */
  encryptAll?: boolean;
  /** Needed for either of the above. */
  password?: string;
}

export type FileProblem = 'not-json' | 'not-project' | 'newer' | 'damaged';
export class FileError extends Error {
  constructor(readonly problem: FileProblem) {
    super(problem);
  }
}

/** A file as read: a project ready to use, or one that needs its password first. */
export type Parsed = { kind: 'plain'; project: Project; credentials: Box | null } | { kind: 'encrypted'; box: Box };

function plainObject(project: Project) {
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    savedAt: new Date().toISOString(),
    ...(project.example ? { example: project.example } : {}),
    title: project.title,
    head: project.head,
    settings: project.settings,
    categories: project.categories,
    profiles: project.profiles,
    follows: project.follows,
    posts: project.posts,
    topics: project.topics,
    spending: project.spending,
  };
}

/** The text of a project file. Credentials can't get into it unencrypted: without a password this throws. */
export async function serialize(project: Project, options: SaveOptions = {}): Promise<string> {
  const { credentials, encryptAll, password } = options;
  if ((credentials || encryptAll) && !password) throw new Error('password-needed');
  const content: Record<string, unknown> = plainObject(project);
  if (credentials) content.credentials = await seal(JSON.stringify(credentials), password!, 'credentials');
  if (!encryptAll) return JSON.stringify(content, null, 2) + '\n';
  const box = await seal(JSON.stringify(content), password!, 'file');
  return JSON.stringify({ format: FORMAT_ENCRYPTED, version: FORMAT_VERSION, content: box }, null, 2) + '\n';
}

export function parse(text: string): Parsed {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new FileError('not-json');
  }
  if (!isRecord(raw) || (raw.format !== FORMAT && raw.format !== FORMAT_ENCRYPTED)) throw new FileError('not-project');
  if (typeof raw.version !== 'number') throw new FileError('damaged');
  if (raw.version > FORMAT_VERSION) throw new FileError('newer');
  if (raw.format === FORMAT_ENCRYPTED) {
    if (!isBox(raw.content)) throw new FileError('damaged');
    return { kind: 'encrypted', box: raw.content };
  }
  return { kind: 'plain', project: readProject(raw), credentials: isBox(raw.credentials) ? raw.credentials : null };
}

export async function decryptFile(box: Box, password: string): Promise<{ project: Project; credentials: Box | null }> {
  const parsed = parse(await unseal(box, password, 'file'));
  if (parsed.kind !== 'plain') throw new FileError('damaged');
  return parsed;
}

export async function decryptCredentials(box: Box, password: string): Promise<Credentials> {
  const raw: unknown = JSON.parse(await unseal(box, password, 'credentials'));
  if (isRecord(raw) && typeof raw.bearer === 'string') return { bearer: raw.bearer };
  if (!isRecord(raw) || typeof raw.key !== 'string' || typeof raw.secret !== 'string') throw new FileError('damaged');
  return { key: raw.key, secret: raw.secret };
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const date = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** Pictures are only ever loaded from X's own picture servers, whatever a file says. */
export function safePhoto(v: unknown): string {
  if (typeof v !== 'string') return '';
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && (url.host === 'pbs.twimg.com' || url.host === 'abs.twimg.com') ? url.href : '';
  } catch {
    return '';
  }
}

function readExtra(x: Record<string, unknown>): Extra {
  return {
    likes: count(x.likes), media: count(x.media), listed: count(x.listed), verifiedFollowers: count(x.verifiedFollowers),
    location: str(x.location, 200), link: str(x.link, 1000), banner: safePhoto(x.banner), verified: str(x.verified, 30),
    identity: x.identity === true, parody: x.parody === true,
  };
}

function readPast(v: unknown): Past[] {
  return list(v).slice(-40).flatMap((x) => {
    const at = date(x.at);
    return at ? [{ at, username: str(x.username, 20), name: str(x.name, 200), followers: count(x.followers), following: count(x.following), posts: count(x.posts), likes: count(x.likes) }] : [];
  });
}

function readPage(v: unknown): FollowerPage {
  const page = isRecord(v) ? v : {};
  const token = str(page.token, 500);
  return page.state === 'done' ? { state: 'done' } : page.state === 'more' && /^[A-Za-z0-9]+$/.test(token) ? { state: 'more', token } : { state: 'none' };
}

/** Anything that says it is an example stays one, so its invented ids are never asked to X. */
function readExample(v: unknown): { example?: Example } {
  if (v === undefined) return {};
  const x = isRecord(v) ? v : {};
  return { example: { at: date(x.at) ?? new Date(0).toISOString(), lang: x.lang === 'es' ? 'es' : 'en' } };
}

function readCounts(v: unknown): HourCounts | undefined {
  if (!isRecord(v) || !Array.isArray(v.hours)) return undefined;
  const at = date(v.at);
  const start = date(v.start);
  return at && start ? { at, start, hours: v.hours.slice(0, 24 * 92).map(count) } : undefined;
}

const KINDS: TweetKind[] = ['post', 'repost', 'reply', 'quote'];
const texts = (v: unknown, max: number, most = 50): string[] => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x).slice(0, most).map((x) => x.slice(0, max));

function readTweets(v: unknown): Tweet[] {
  return list(v).slice(0, 1000).flatMap((x): Tweet[] => {
    const id = str(x.id, 30);
    const at = date(x.at);
    const kind = KINDS.find((k) => k === x.kind);
    const to = str(x.to, 20);
    return id && at && kind ? [{ id, at, kind, ...(/^[A-Za-z0-9_]+$/.test(to) ? { to } : {}), tags: texts(x.tags, 100), links: texts(x.links, 1000) }] : [];
  });
}

/** The name and the id come from the text again, so they always agree. */
function readTopics(v: unknown, known: { has(id: string): boolean }): Topic[] {
  const topics = new Map<string, Topic>();
  for (const x of list(v)) {
    const text = str(x.text, 200);
    const about = aboutOf(x.kind, text);
    if (!about || topics.has(about.id)) continue;
    const counts = readCounts(x.counts);
    const uses = list(x.uses).flatMap((u) => {
      const [id, author, at, kind] = [str(u.id, 30), str(u.author, 30), date(u.at), KINDS.find((k) => k === u.kind)];
      return id && at && kind && known.has(author) ? [{ id, at, author, kind }] : [];
    });
    const usesAt = date(x.usesAt);
    const peopleAt = date(x.peopleAt);
    const people = peopleAt ? { people: texts(x.people, 30, 100_000).filter((id) => known.has(id)), peopleAt, page: readPage(x.page) } : {};
    topics.set(about.id, { ...about, ...(str(x.name, 100) ? { name: str(x.name, 100) } : {}), ...(counts ? { counts } : {}), uses, ...(usesAt ? { usesAt } : {}), ...people });
  }
  return [...topics.values()];
}

function readSpending(v: unknown[]): Spend[] {
  return list(v)
    .flatMap((x): Spend[] => {
      const at = date(x.at);
      const kind = SPEND_KINDS.find((k) => k === x.kind);
      const usd = typeof x.usd === 'number' && Number.isFinite(x.usd) && x.usd >= 0 ? x.usd : null;
      if (!at || !kind || usd === null) return [];
      const about = str(x.about, 250);
      const posts = count(x.posts);
      const lists = count(x.lists);
      return [{ at, kind, profiles: count(x.profiles) ?? 0, ...(posts ? { posts } : {}), ...(lists ? { lists } : {}), usd, ...(about ? { about } : {}), ...(x.unsure === true ? { unsure: true as const } : {}), ...(x.guess === true ? { guess: true as const } : {}) }];
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Keeps only what has the right shape: files can come from other people. */
function readProject(raw: Record<string, unknown>): Project {
  if (!Array.isArray(raw.profiles)) throw new FileError('damaged');
  const categories = new Map(
    list(raw.categories)
      .filter((c) => typeof c.id === 'string' && c.id && str(c.name, 60).trim())
      .map((c) => [c.id as string, { id: c.id as string, name: str(c.name, 60).trim(), color: /^#[0-9a-f]{6}$/i.test(str(c.color, 7)) ? (c.color as string) : '#868e96' }]),
  );
  const profiles = new Map<string, Profile>();
  for (const p of list(raw.profiles)) {
    const id = str(p.id, 30);
    const username = str(p.username, 20);
    if (!/^\d+$/.test(id) || !/^[A-Za-z0-9_]{1,20}$/.test(username) || profiles.has(id)) continue;
    const position = readPage(p.page);
    profiles.set(id, {
      id,
      username,
      name: str(p.name, 200) || username,
      bio: str(p.bio, 2000),
      photo: safePhoto(p.photo),
      createdAt: date(p.createdAt),
      followers: count(p.followers),
      following: count(p.following),
      posts: count(p.posts),
      protected: p.protected === true,
      ...(isRecord(p.extra) ? { extra: readExtra(p.extra) } : {}),
      ...(list(p.past).length ? { past: readPast(p.past) } : {}),
      fetchedAt: date(p.fetchedAt) ?? new Date(0).toISOString(),
      lookedUpAt: date(p.lookedUpAt),
      // Files from before this date was kept: the profile's own date is the closest there is.
      followersAt: date(p.followersAt) ?? (position.state === 'none' ? null : (date(p.fetchedAt) ?? null)),
      notes: str(p.notes, 20_000),
      categories: [...new Set(Array.isArray(p.categories) ? p.categories : [])].filter((id): id is string => typeof id === 'string' && categories.has(id)),
      starred: p.starred === true,
      ...(Array.isArray(p.seen) && p.seen.length ? { seen: p.seen.slice(0, 40).map((x) => str(x, 60)).filter(Boolean) } : {}),
      page: position,
      ...(date(p.followingAt) ? { followingAt: date(p.followingAt)!, followingPage: readPage(p.followingPage) } : {}),
      ...(readCounts(p.activity) ? { activity: readCounts(p.activity) } : {}),
      ...(date(p.tweetsAt) ? { tweets: readTweets(p.tweets), tweetsAt: date(p.tweetsAt)! } : {}),
      ...(date(p.listsAt) ? { lists: list(p.lists).slice(0, 1000).flatMap((x): XList[] => (/^\d+$/.test(str(x.id, 30)) ? [{ id: str(x.id, 30), name: str(x.name, 100), members: count(x.members) }] : [])), listsAt: date(p.listsAt)!, listsPage: readPage(p.listsPage) } : {}),
    });
  }
  const follows = new Map<string, Follow>();
  for (const f of list(raw.follows)) {
    const source = str(f.source, 30);
    const target = str(f.target, 30);
    const old = follows.get(followKey(source, target));
    if (source !== target && profiles.has(source) && profiles.has(target) && (!old || old.manual)) follows.set(followKey(source, target), { source, target, ...(f.manual === true ? { manual: true as const } : f.via === 'following' ? { via: 'following' as const } : {}) });
  }
  const posts = new Map<string, Post>();
  for (const x of list(raw.posts)) {
    const id = str(x.id, 30);
    const author = str(x.author, 20);
    if (!/^\d+$/.test(id) || posts.has(id)) continue;
    posts.set(id, {
      id,
      author: /^[A-Za-z0-9_]{1,20}$/.test(author) ? author : '',
      name: str(x.name, 80),
      people: [...new Set(Array.isArray(x.people) ? x.people : [])].filter((p): p is string => typeof p === 'string' && profiles.has(p)),
      repostsAt: date(x.repostsAt) ?? new Date(0).toISOString(),
      page: readPage(x.page),
      ...(date(x.timesAt) && isRecord(x.times) ? { times: Object.fromEntries(Object.entries(x.times).filter(([p, at]) => /^\d+$/.test(p) && date(at))) as Record<string, string>, timesAt: date(x.timesAt)!, timesPage: readPage(x.timesPage) } : {}),
    });
  }
  const head = str(raw.head, 30);
  const project = {
    ...readExample(raw.example),
    title: str(raw.title, 200),
    head: profiles.has(head) ? head : (profiles.keys().next().value ?? null),
    settings: cleanSettings(isRecord(raw.settings) ? raw.settings : undefined),
    categories: [...categories.values()],
    profiles: [...profiles.values()],
    follows: [...follows.values()],
    posts: [...posts.values()],
    topics: readTopics(raw.topics, profiles),
  };
  // Files from before the history: as much of it as their dates show.
  return { ...project, spending: Array.isArray(raw.spending) ? readSpending(raw.spending) : estimateSpending(project) };
}

export function fileName(project: Project, now = new Date()): string {
  const name = project.title.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${name}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.snakeheads.json`;
}
