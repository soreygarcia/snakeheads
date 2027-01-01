import { describe, expect, it } from 'vitest';
import { Gate, PAUSE_MS } from './gate';
import { cleanSettings } from './model';

const settings = cleanSettings({ perClick: 20, capUsd: 0.5, pricePerProfile: 0.01 });

describe('Gate', () => {
  it('lets one request out at a time, with a pause after it', () => {
    let now = 1_000_000;
    const g = new Gate(() => now);
    g.begin('user', 1, settings);
    expect(g.check('followers', 20, settings)).toEqual({ why: 'busy' });
    expect(() => g.begin('followers', 20, settings)).toThrow('busy');
    g.finish('user', 1, settings);
    expect(g.check('followers', 20, settings)).toEqual({ why: 'pause', until: now + PAUSE_MS });
    now += PAUSE_MS;
    expect(g.check('followers', 20, settings)).toBeNull();
  });

  it('stops before going over the cap, and counts what X returned', () => {
    let now = 0;
    const g = new Gate(() => now);
    for (let i = 0; i < 2; i++) {
      g.begin('followers', 20, settings);
      g.finish('followers', 20, settings);
      now += PAUSE_MS;
    }
    expect(g.profiles).toBe(40);
    expect(g.spentUsd).toBeCloseTo(0.4);
    expect(g.check('followers', 20, settings)).toMatchObject({ why: 'cap' });
    expect(g.check('followers', 10, settings)).toBeNull();
  });

  it('after a 429, stays closed until the time X gives', () => {
    let now = 1000;
    const g = new Gate(() => now);
    g.begin('followers', 20, settings);
    g.finish('followers', 0, settings, { remaining: 0, resetAt: 600_000, tooMany: true });
    now = 599_999;
    expect(g.check('followers', 20, settings)).toEqual({ why: 'limit', until: 600_000 });
    expect(g.check('user', 1, settings)).toBeNull();
    now = 600_000;
    expect(g.check('followers', 20, settings)).toBeNull();
  });

  it('after a 429 without a time, waits a whole window', () => {
    const g = new Gate(() => 0);
    g.begin('user', 1, settings);
    g.finish('user', 0, settings, { remaining: null, resetAt: null, tooMany: true });
    expect(g.check('user', 1, settings)).toEqual({ why: 'limit', until: 900_000 });
  });

  it('stops by itself when X says none are left', () => {
    const g = new Gate(() => 0);
    g.begin('followers', 5, settings);
    g.finish('followers', 5, settings, { remaining: 0, resetAt: 50_000 });
    expect(g.check('followers', 5, settings)).toEqual({ why: 'limit', until: 50_000 });
  });
});

it('keeps settings within low limits', () => {
  // A date only goes with prices the person wrote.
  expect(cleanSettings({ pricesAt: '2027-02-01' }).pricesAt).toBeUndefined();
  expect(cleanSettings({ pricePerProfile: 0.02, pricesAt: '2027-02-01' }).pricesAt).toBe('2027-02-01T00:00:00.000Z');
  expect(cleanSettings({ perClick: 1000, capUsd: -1, pricePerProfile: 0 })).toEqual({ perClick: 50, capUsd: 0, pricePerProfile: 0.001, pricePerPost: 0.005 });
  expect(cleanSettings(undefined).perClick).toBe(20);
});
