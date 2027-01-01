import type { Settings } from './model';

export type Endpoint = 'connect' | 'user' | 'followers' | 'following' | 'reposts' | 'count' | 'tweets' | 'mentions' | 'search' | 'times' | 'lists' | 'members' | 'affiliates' | 'found';

/** What a request brings, or could: each thing has its price. A number alone: profiles. */
export type Bill = number | { profiles?: number; posts?: number; lists?: number; /** Counts, paid by request. */ counts?: number };
export const profilesIn = (bill: Bill): number => (typeof bill === 'number' ? bill : (bill.profiles ?? 0));
export const costOf = (bill: Bill, s: Settings): number => profilesIn(bill) * s.pricePerProfile + (typeof bill === 'number' ? 0 : ((bill.posts ?? 0) + (bill.lists ?? 0) + (bill.counts ?? 0)) * s.pricePerPost);

/** What X says about its limits, after each answer. Times in ms since 1970. */
export interface LimitInfo {
  remaining: number | null;
  resetAt: number | null;
}

export type Refusal = { why: 'busy' } | { why: 'pause'; until: number } | { why: 'limit'; until: number } | { why: 'cap'; wouldSpend: number };

/** Pause between one request and the next. */
export const PAUSE_MS = 3000;
/** When X says "too many" without saying until when: its window is 15 minutes. */
const UNKNOWN_WAIT_MS = 15 * 60_000;

/**
 * Decides whether a request may go out: one at a time, a pause in between, X's own
 * limits, and the most the person wants to spend. It never sends or repeats anything.
 */
export class Gate {
  requests = 0;
  /** Profiles counted as paid for in this session (the most they could be, when unsure). */
  profiles = 0;
  spentUsd = 0;
  busy = false;
  private pauseUntil = 0;
  private readonly limitUntil: Record<Endpoint, number> = { connect: 0, user: 0, followers: 0, following: 0, reposts: 0, count: 0, tweets: 0, mentions: 0, search: 0, times: 0, lists: 0, members: 0, affiliates: 0, found: 0 };

  constructor(private readonly now: () => number = Date.now) {}

  check(endpoint: Endpoint, bill: Bill, settings: Settings): Refusal | null {
    const now = this.now();
    if (this.busy) return { why: 'busy' };
    if (this.limitUntil[endpoint] > now) return { why: 'limit', until: this.limitUntil[endpoint] };
    if (this.pauseUntil > now) return { why: 'pause', until: this.pauseUntil };
    const wouldSpend = this.spentUsd + costOf(bill, settings);
    if (wouldSpend > settings.capUsd + 1e-9) return { why: 'cap', wouldSpend };
    return null;
  }

  /** Call right before sending. Throws if the request isn't allowed. */
  begin(endpoint: Endpoint, bill: Bill, settings: Settings): void {
    const refusal = this.check(endpoint, bill, settings);
    if (refusal) throw new Error(refusal.why);
    this.busy = true;
    this.requests++;
  }

  /** Call once when it ends, however it ends. `bill`: what X returned (or may have charged). */
  finish(endpoint: Endpoint, bill: Bill, settings: Settings, limit?: LimitInfo & { tooMany?: boolean }): void {
    const now = this.now();
    this.busy = false;
    this.pauseUntil = now + PAUSE_MS;
    this.profiles += profilesIn(bill);
    this.spentUsd += costOf(bill, settings);
    if (limit?.tooMany) this.limitUntil[endpoint] = limit.resetAt && limit.resetAt > now ? limit.resetAt : now + UNKNOWN_WAIT_MS;
    else if (limit?.remaining === 0 && limit.resetAt) this.limitUntil[endpoint] = limit.resetAt;
  }
}
