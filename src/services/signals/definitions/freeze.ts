import { z } from 'zod';
import type { SignalDefinition } from './types';
import { serviceAreaZipsSchema } from './_shared';
import { logger } from '../../../config/logger';
import { findFreezeWindow, getHourlyForecastForZip } from '../weather/nws';

/**
 * Freeze warnings — the second flagship signal. Targets plumbers and
 * pipe-fitters; fires when temperatures in any of the user's watched
 * ZIPs are forecast to drop below the user-set threshold for at least
 * the user-set duration.
 *
 * Uses the National Weather Service hourly forecast for each watched ZIP and
 * fires when a below-threshold window is sustained long enough to create pipe
 * risk. No API key required, but `NWS_USER_AGENT` should identify the app in
 * production.
 */

export const freezeConfigSchema = z.object({
  zips: serviceAreaZipsSchema,
  /** °F. Pipes typically at risk below 28°F sustained. */
  thresholdTempF: z.number().min(-30).max(50).default(28),
  /** Hours below threshold required to fire. */
  durationHours: z.number().min(1).max(72).default(4),
});

export type FreezeConfig = z.infer<typeof freezeConfigSchema>;

export const freezeDefinition: SignalDefinition<'freeze', FreezeConfig> = {
  type: 'freeze',
  vertical: 'plumbing',
  catalog: {
    slug: 'freeze-warnings',
    name: 'Freeze Warnings',
    description:
      'Get notified when temperatures in your area are forecast to drop below your threshold for long enough to put pipes at risk.',
    defaultCadenceMinutes: 60,
  },
  configSchema: freezeConfigSchema,
  provider: {
    signalType: 'freeze',
    configSchema: freezeConfigSchema,
    async evaluate(ctx) {
      // Validates the stored config every run so a schema drift fails
      // fast rather than crashing the dispatcher mid-loop.
      const config = freezeConfigSchema.parse(ctx.config);

      try {
        for (const zip of config.zips) {
          const periods = await getHourlyForecastForZip(zip);
          const match = findFreezeWindow(periods, config.thresholdTempF, config.durationHours);
          if (!match) continue;

          return {
            fired: true,
            title: `Freeze risk forecast near ${zip}`,
            summary: `Temperatures near ${zip} are forecast to stay at or below ${config.thresholdTempF}°F for about ${Math.round(match.durationHours)} hours. Plumbers may see frozen-pipe demand rise.`,
            details: {
              zip,
              thresholdTempF: config.thresholdTempF,
              durationHours: Math.round(match.durationHours * 10) / 10,
              requiredDurationHours: config.durationHours,
              minTempF: match.minTempF,
              startsAt: match.startTime.toISOString(),
              endsAt: match.endTime.toISOString(),
              source: 'National Weather Service hourly forecast',
            },
            occurredAt: match.startTime,
          };
        }

        return {
          fired: false,
          reason: `no ${config.durationHours}h freeze window at or below ${config.thresholdTempF}°F`,
        };
      } catch (err) {
        logger.warn(
          { err, subscriptionId: ctx.subscriptionId, signalType: 'freeze' },
          '[signals] freeze upstream unavailable',
        );
        return {
          fired: false,
          reason: 'freeze upstream unavailable',
        };
      }
    },
  },
};
