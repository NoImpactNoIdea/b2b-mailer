import { describe, expect, it } from 'vitest';
import { findFreezeWindow, findHailAlert, type HourlyForecastPeriod, type NwsAlert } from './nws';

const period = (hour: number, temperature: number): HourlyForecastPeriod => ({
  startTime: `2026-01-01T${String(hour).padStart(2, '0')}:00:00-05:00`,
  endTime: `2026-01-01T${String(hour + 1).padStart(2, '0')}:00:00-05:00`,
  temperature,
  temperatureUnit: 'F',
});

const alert = (overrides: Partial<NwsAlert> = {}): NwsAlert => ({
  id: 'alert-1',
  event: 'Severe Thunderstorm Warning',
  headline: 'Severe thunderstorm warning',
  description: 'Radar indicates quarter size hail and 60 mph wind gusts.',
  areaDesc: 'Fulton County',
  parameters: {},
  ...overrides,
});

describe('findFreezeWindow', () => {
  it('returns the first sustained below-threshold window', () => {
    const match = findFreezeWindow(
      [period(0, 35), period(1, 28), period(2, 27), period(3, 26), period(4, 31)],
      28,
      3,
    );

    expect(match?.startTime.toISOString()).toBe('2026-01-01T06:00:00.000Z');
    expect(match?.endTime.toISOString()).toBe('2026-01-01T09:00:00.000Z');
    expect(match?.minTempF).toBe(26);
  });

  it('returns null when the cold stretch is too short', () => {
    const match = findFreezeWindow([period(1, 27), period(2, 29), period(3, 27)], 28, 2);
    expect(match).toBeNull();
  });
});

describe('findHailAlert', () => {
  it('matches explicit hail sizes at or above threshold', () => {
    const match = findHailAlert(
      [alert({ description: 'Storm capable of producing 1.25 inch hail.' })],
      1,
    );

    expect(match?.hailSizeIn).toBe(1.25);
    expect(match?.alert.areaDesc).toBe('Fulton County');
  });

  it('matches named hail sizes', () => {
    const match = findHailAlert([alert({ description: 'Golf ball size hail expected.' })], 1.5);
    expect(match?.hailSizeIn).toBe(1.75);
  });

  it('ignores hail below threshold', () => {
    const match = findHailAlert([alert({ description: 'Penny size hail possible.' })], 1);
    expect(match).toBeNull();
  });
});
