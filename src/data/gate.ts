import type { Settings } from './model';

export type Endpoint = 'connect' | 'user' | 'followers' | 'following' | 'reposts';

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
  private readonly limitUntil: Record<Endpoint, number> = { connect: 0, user: 0, followers: 0, following: 0, reposts: 0 };

  constructor(private readonly now: () => number = Date.now) {}

  check(endpoint: Endpoint, profiles: number, settings: Settings): Refusal | null {
    const now = this.now();
    if (this.busy) return { why: 'busy' };
    if (this.limitUntil[endpoint] > now) return { why: 'limit', until: this.limitUntil[endpoint] };
    if (this.pauseUntil > now) return { why: 'pause', until: this.pauseUntil };
    const wouldSpend = this.spentUsd + profiles * settings.pricePerProfile;
    if (wouldSpend > settings.capUsd + 1e-9) return { why: 'cap', wouldSpend };
    return null;
  }

  /** Call right before sending. Throws if the request isn't allowed. */
  begin(endpoint: Endpoint, profiles: number, settings: Settings): void {
    const refusal = this.check(endpoint, profiles, settings);
    if (refusal) throw new Error(refusal.why);
    this.busy = true;
    this.requests++;
  }

  /** Call once when it ends, however it ends. `profiles`: how many X returned (or may have charged). */
  finish(endpoint: Endpoint, profiles: number, settings: Settings, limit?: LimitInfo & { tooMany?: boolean }): void {
    const now = this.now();
    this.busy = false;
    this.pauseUntil = now + PAUSE_MS;
    this.profiles += profiles;
    this.spentUsd += profiles * settings.pricePerProfile;
    if (limit?.tooMany) this.limitUntil[endpoint] = limit.resetAt && limit.resetAt > now ? limit.resetAt : now + UNKNOWN_WAIT_MS;
    else if (limit?.remaining === 0 && limit.resetAt) this.limitUntil[endpoint] = limit.resetAt;
  }
}
