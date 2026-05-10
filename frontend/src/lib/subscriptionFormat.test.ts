import { describe, expect, it } from 'vitest';
import { relativeTime, summarizeServiceArea, summarizeThreshold } from './subscriptionFormat';

/**
 * These are the format helpers powering the dashboard cards. They're pure
 * functions, so a quick table-driven check covers the contract without
 * touching the DOM. If you change the backend `configSchemas`, mirror it
 * here and the new shapes will be exercised.
 */

describe('summarizeServiceArea', () => {
  it('returns em-dash when zips missing or empty', () => {
    expect(summarizeServiceArea({})).toBe('—');
    expect(summarizeServiceArea({ zips: [] })).toBe('—');
  });

  it('lists up to three ZIPs verbatim', () => {
    expect(summarizeServiceArea({ zips: ['78701', '78702', '78703'] })).toBe('78701, 78702, 78703');
  });

  it('shows "+N" overflow past three ZIPs', () => {
    expect(summarizeServiceArea({ zips: ['78701', '78702', '78703', '78704', '78705'] })).toBe(
      '78701, 78702, 78703 +2',
    );
  });
});

describe('summarizeThreshold', () => {
  it('renders signal-specific copy for each known type', () => {
    expect(summarizeThreshold('hail', { minHailSizeIn: 1.25 })).toBe('Hail ≥ 1.25″');
    expect(summarizeThreshold('freeze', { thresholdTempF: 28, durationHours: 4 })).toBe(
      'Below 28°F for 4+ hours',
    );
    expect(summarizeThreshold('mock', { minScore: 0.5 })).toBe('Demo threshold 0.50');
  });

  it('falls back to em-dash on the unknown-signal case', () => {
    // Cast: simulating drift — the union has shrunk and an old signal
    // type is still kicking around in some user's local cache.
    expect(summarizeThreshold('mystery' as never, {})).toBe('—');
  });
});

describe('relativeTime', () => {
  it('handles the never-evaluated cases', () => {
    expect(relativeTime(null)).toBe('Not yet evaluated');
    expect(relativeTime(null, true)).toBe('Paused — never evaluated');
  });

  it('rounds down to the appropriate unit', () => {
    const now = Date.now();
    const tenMinAgo = new Date(now - 10 * 60_000).toISOString();
    const fiveHrAgo = new Date(now - 5 * 60 * 60_000).toISOString();
    expect(relativeTime(tenMinAgo)).toBe('10 min ago');
    expect(relativeTime(fiveHrAgo)).toBe('5 hr ago');
  });

  it('prefixes "Paused —" when the subscription is paused', () => {
    const tenMinAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    expect(relativeTime(tenMinAgo, true)).toBe('Paused — 10 min ago');
  });
});
