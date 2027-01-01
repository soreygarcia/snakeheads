/** A project in memory (see README for the file format). */
export const FORMAT = 'snakeheads';
export const FORMAT_ENCRYPTED = 'snakeheads-encrypted';
export const FORMAT_VERSION = 4;

/** What X says about a profile. */
export interface XUser {
  /** X's own id: it stays the same when the username changes. */
  id: string;
  username: string;
  name: string;
  bio: string;
  photo: string;
  createdAt: string | null;
  followers: number | null;
  following: number | null;
  posts: number | null;
  protected: boolean;
  /** Missing in profiles that came before the app kept it. */
  extra?: Extra;
}

/** The rest of what X says for the same price. Empty text: the profile has none. */
export interface Extra {
  /** Posts it has liked. */
  likes: number | null;
  /** Pictures and videos it has posted. */
  media: number | null;
  /** Lists it is in. */
  listed: number | null;
  verifiedFollowers: number | null;
  location: string;
  link: string;
  banner: string;
  /** X's kind of check mark (blue, business, government…), or empty. */
  verified: string;
  identity: boolean;
  parody: boolean;
}

/** How a profile was on an earlier date. Paid for then, so it is kept. */
export interface Past {
  /** Last date it was known to be like this. */
  at: string;
  username: string;
  name: string;
  followers: number | null;
  following: number | null;
  posts: number | null;
  likes: number | null;
}

export interface Profile extends XUser {
  /** When its data last came from X, asked for directly or as someone's follower. */
  fetchedAt: string;
  /** When X was last asked for this one profile. Null: it only came as someone's follower. */
  lookedUpAt: string | null;
  /** When X was last asked for its followers. Null: never. */
  followersAt: string | null;
  /** The person's own notes, apart from the biography. */
  notes: string;
  /** Ids of the person's own categories: none, one or several. */
  categories: string[];
  /** Marked by the person as worth a closer look. The app never sets it. */
  starred: boolean;
  /** Reasons to highlight it that the person already looked at and left. A new one calls attention again. */
  seen?: string[];
  /** Earlier versions, oldest first, when something changed or a day had passed. */
  past?: Past[];
  /** How far its followers were read. */
  page: FollowerPage;
  /** When X was last asked for who it follows. Missing: never. */
  followingAt?: string;
  /** How far those it follows were read. */
  followingPage?: FollowerPage;
}

/** The two lists X has of a profile: who follows it, and who it follows. */
export type Side = 'followers' | 'following';

export const pageOf = (p: Profile, side: Side): FollowerPage => (side === 'followers' ? p.page : (p.followingPage ?? { state: 'none' }));
export const askedAt = (p: Profile, side: Side): string | null => (side === 'followers' ? p.followersAt : (p.followingAt ?? null));

export type FollowerPage = { state: 'none' } | { state: 'more'; token: string } | { state: 'done' };

/** A post whose reposters were asked for. The app never reads what the post says. */
export interface Post {
  /** X's id, from the link. */
  id: string;
  /** Username in the link, or empty. */
  author: string;
  /** The person's own name for it. */
  name: string;
  /** Ids of the profiles that reposted it, as far as they were read. */
  people: string[];
  repostsAt: string;
  page: FollowerPage;
}

export interface Category {
  id: string;
  name: string;
  /** #rrggbb */
  color: string;
}

/** `source` follows `target`. */
export interface Follow {
  source: string;
  target: string;
  /** Noted by the person. Missing: X said it. */
  manual?: true;
  /** It came from the list of who `source` follows. Missing: from the followers of `target`. */
  via?: 'following';
}

export interface Settings {
  /** Profiles asked for with each click. */
  perClick: number;
  /** Most to spend in a session, in USD. */
  capUsd: number;
  /** Approximate price of each profile X returns, in USD. */
  pricePerProfile: number;
}

export type SpendKind = 'user' | 'followers' | 'following' | 'reposts' | 'other';

/** One request that brought profiles, or that X may have charged for. Undo never takes it away. */
export interface Spend {
  at: string;
  kind: SpendKind;
  profiles: number;
  /** Approximate, at the price set then. */
  usd: number;
  /** Id of the profile it was about, or of the post for reposts. */
  about?: string;
  /** No answer came, so these are the most it could have cost. */
  unsure?: true;
  /** Worked out from the dates of a file from before this history. */
  guess?: true;
}

/** Marks the invented example: its requests are answered by the app itself, never by X. */
export interface Example {
  /** When it was opened. */
  at: string;
  lang: 'en' | 'es';
}

export interface Project {
  example?: Example;
  title: string;
  /** Id of the profile the project started from. */
  head: string | null;
  settings: Settings;
  categories: Category[];
  profiles: Profile[];
  follows: Follow[];
  posts: Post[];
  /** Everything this project has cost, oldest first. */
  spending: Spend[];
}

export const MAX_PER_CLICK = 50;
export const DEFAULT_SETTINGS: Settings = { perClick: 20, capUsd: 2, pricePerProfile: 0.01 };

export function cleanSettings(input: Partial<Record<keyof Settings, unknown>> | undefined): Settings {
  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  return {
    perClick: Math.round(num(input?.perClick, 1, MAX_PER_CLICK, DEFAULT_SETTINGS.perClick)),
    capUsd: num(input?.capUsd, 0, 1000, DEFAULT_SETTINGS.capUsd),
    pricePerProfile: num(input?.pricePerProfile, 0.001, 1, DEFAULT_SETTINGS.pricePerProfile),
  };
}

export const followKey = (source: string, target: string): string => `${source}>${target}`;

/** Undirected key for the line drawn between two profiles. */
export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

export const CATEGORY_PALETTE = ['#4c6ef5', '#e8590c', '#2f9e44', '#c2255c', '#7048e8', '#0c8599', '#e67700', '#868e96'];
