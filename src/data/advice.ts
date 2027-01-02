import type { Profile, Project } from './model';
import { leanOf, postsPerDay, recentPerDay, startingPoints } from './patterns';
import { sharedGroups, type Shared } from './shared';

/** A criterion a profile meets: an observable characteristic, or something that affects requesting its followers. */
export type Reason =
  | { kind: 'joins'; names: string[]; ids: string[] }
  | { kind: 'link' | 'bio' | 'name' | 'day'; /** The others that have the same. */ ids: string[] }
  | { kind: 'rhythm'; perDay: number }
  | { kind: 'renamed'; from: string }
  | { kind: 'private' | 'follows-many' | 'few-followers' | 'silent' | 'huge' };

export interface Advice {
  /** Which kind of criteria it meets: characteristics in `look`, or only request notes in `skip`. */
  suggest: 'highlight' | 'skip' | null;
  look: Reason[];
  skip: Reason[];
}

export const FEW_FOLLOWERS = 10;
export const HUGE_FOLLOWERS = 100_000;
export const FAST_PER_DAY = 50;
/** How many profiles created the same day make a group. */
export const SAME_DAY = 3;

/** What is the same for every profile, worked out once. */
interface Context {
  starts: ReturnType<typeof startingPoints>;
  near: Map<string, Set<string>>;
  shared: Map<string, Shared[]>;
}

function contextOf(project: Project): Context {
  const near: Context['near'] = new Map(project.profiles.map((p) => [p.id, new Set()]));
  for (const { source, target } of project.follows) {
    near.get(source)?.add(target);
    near.get(target)?.add(source);
  }
  const shared: Context['shared'] = new Map();
  for (const g of sharedGroups(project.profiles)) {
    if (g.kind !== 'link' && g.kind !== 'bio' && g.kind !== 'name' && !(g.kind === 'day' && g.ids.length >= SAME_DAY)) continue;
    for (const id of g.ids) shared.set(id, [...(shared.get(id) ?? []), g]);
  }
  return { starts: startingPoints(project), near, shared };
}

/** What tells one criterion from another. One more profile sharing the same isn't a new one; joining one more of the person's is. */
const reasonKey = (r: Reason): string => (r.kind === 'joins' ? `joins ${r.names.length}` : r.kind === 'renamed' ? `renamed ${r.from}` : r.kind);

/** Whether the person already reviewed every criterion it meets now. */
export const isSeen = (p: Profile, a: Advice): boolean => !!a.look.length && a.look.every((r) => p.seen?.includes(reasonKey(r)));

/** Mark it as reviewed, or as pending again. */
export function markSeen(project: Project, id: string, on: boolean): void {
  const p = project.profiles.find((x) => x.id === id);
  const a = p && adviceFor(p, project);
  if (!p || !a) return;
  if (on) p.seen = [...new Set([...(p.seen ?? []), ...a.look.map(reasonKey)])];
  else delete p.seen;
}

/** Those that meet some criterion and aren't highlighted nor reviewed yet. */
export function suggestedIds(project: Project, advice = allAdvice(project)): Set<string> {
  const calls = (p: Profile) => {
    const a = p.starred ? null : advice.get(p.id);
    return a?.suggest === 'highlight' && !isSeen(p, a);
  };
  return new Set(project.profiles.filter(calls).map((p) => p.id));
}

/** The criteria each profile meets, all at once. */
export function allAdvice(project: Project): Map<string, Advice> {
  const context = contextOf(project);
  return new Map(project.profiles.flatMap((p) => {
    const a = adviceFor(p, project, context);
    return a ? [[p.id, a] as const] : [];
  }));
}

/** Null for the main profile: the criteria are relative to it. */
export function adviceFor(p: Profile, project: Project, { starts, near, shared }: Context = contextOf(project)): Advice | null {
  if (p.id === project.head) return null;
  const look: Reason[] = [];
  const joined = starts.filter((s) => s.id !== p.id && near.get(p.id)?.has(s.id));
  if (joined.length > 1) look.push({ kind: 'joins', names: joined.map((s) => s.name), ids: joined.map((s) => s.id) });
  for (const g of shared.get(p.id) ?? []) look.push({ kind: g.kind as 'link' | 'bio' | 'name' | 'day', ids: g.ids.filter((id) => id !== p.id) });
  const perDay = Math.max(postsPerDay(p) ?? 0, recentPerDay(p) ?? 0);
  if (perDay >= FAST_PER_DAY) look.push({ kind: 'rhythm', perDay });
  const before = p.past?.filter((x) => x.username.toLowerCase() !== p.username.toLowerCase()).at(-1);
  if (before) look.push({ kind: 'renamed', from: before.username });

  const skip: Reason[] = [];
  // Once its followers were requested, these notes no longer apply.
  if (!p.followersAt) {
    if (p.protected) skip.push({ kind: 'private' });
    if (leanOf(p) === 'follows') skip.push({ kind: 'follows-many' });
    if (p.followers !== null && p.followers < FEW_FOLLOWERS) skip.push({ kind: 'few-followers' });
    if (p.followers !== null && p.followers >= HUGE_FOLLOWERS) skip.push({ kind: 'huge' });
    if (p.posts === 0) skip.push({ kind: 'silent' });
  }
  return { suggest: look.length ? 'highlight' : skip.length ? 'skip' : null, look, skip };
}
