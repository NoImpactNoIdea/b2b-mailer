import type { SignalType } from '../api/mailers';

/**
 * Helpers for turning a raw `Subscription.config` object into the human-
 * readable strings shown on subscription cards and the dashboard.
 *
 * Backend stores config as opaque JSON keyed by signalType; the validator
 * (`src/services/signals/configSchemas.ts`) is the source of truth for the
 * shape. These functions reflect that shape on the read side. Adding a
 * new signal means adding a `case` here that mirrors its config schema.
 */

interface ZipBased {
  zips?: string[];
}

const formatZips = (cfg: ZipBased): string => {
  if (!cfg.zips || cfg.zips.length === 0) return '—';
  if (cfg.zips.length <= 3) return cfg.zips.join(', ');
  return `${cfg.zips.slice(0, 3).join(', ')} +${cfg.zips.length - 3}`;
};

export const summarizeServiceArea = (config: Record<string, unknown>): string =>
  formatZips(config as ZipBased);

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Pretty threshold line for a subscription card. Returns "—" if the config
 * is missing the expected fields (defensive — most cards will have valid
 * configs because the backend rejects malformed ones at write time).
 */
export const summarizeThreshold = (
  signalType: SignalType,
  config: Record<string, unknown>,
): string => {
  switch (signalType) {
    case 'hail':
      return `Hail ≥ ${num(config.minHailSizeIn, 1).toFixed(2)}″`;
    case 'freeze':
      return `Below ${num(config.thresholdTempF, 28)}°F for ${num(config.durationHours, 4)}+ hours`;
    case 'mock':
      return `Demo threshold ${num(config.minScore, 0.5).toFixed(2)}`;
    default:
      return '—';
  }
};

/** Friendly relative time for "last evaluated" / "last delivered" lines. */
export const relativeTime = (iso: string | null, paused = false): string => {
  if (!iso) return paused ? 'Paused — never evaluated' : 'Not yet evaluated';
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return paused ? 'Paused — just now' : 'Just now';
  if (min < 60) return paused ? `Paused — ${min} min ago` : `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return paused ? `Paused — ${hr} hr ago` : `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 30)
    return paused
      ? `Paused — ${day} day${day === 1 ? '' : 's'} ago`
      : `${day} day${day === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
};
