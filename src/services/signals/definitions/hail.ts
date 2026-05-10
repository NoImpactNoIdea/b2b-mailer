import { z } from 'zod';
import type { SignalDefinition } from './types';
import { serviceAreaZipsSchema } from './_shared';
import { logger } from '../../../config/logger';
import { findHailAlert, getActiveAlertsForZip } from '../weather/nws';

/**
 * Hail roof alerts — the flagship signal. Targets roofers; fires when
 * hail at or above the user's stone-size threshold drops in any of
 * their watched ZIPs.
 *
 * Uses active National Weather Service alerts for each watched ZIP. This is
 * alert-driven (near-real-time warnings) rather than a post-event NOAA Storm
 * Events archive, which is the right launch behavior for a trades owner who
 * wants to act while demand is forming.
 */

export const hailConfigSchema = z.object({
  zips: serviceAreaZipsSchema,
  /** Inches. 0.75″ ≈ penny, 1.00″ ≈ quarter, 1.50″ ≈ ping-pong. */
  minHailSizeIn: z.number().min(0.25).max(4).default(1),
});

export type HailConfig = z.infer<typeof hailConfigSchema>;

export const hailDefinition: SignalDefinition<'hail', HailConfig> = {
  type: 'hail',
  vertical: 'roofing',
  catalog: {
    slug: 'hail-alerts',
    name: 'Hail Alerts',
    description:
      "When hail of a size you set hits a ZIP you cover, you'll get an email within minutes — affected cities and reported stone size included.",
    defaultCadenceMinutes: 15,
  },
  configSchema: hailConfigSchema,
  provider: {
    signalType: 'hail',
    configSchema: hailConfigSchema,
    async evaluate(ctx) {
      // Validates the stored config every run so a schema drift fails
      // fast rather than crashing the dispatcher mid-loop.
      const config = hailConfigSchema.parse(ctx.config);

      try {
        for (const zip of config.zips) {
          const alerts = await getActiveAlertsForZip(zip);
          const match = findHailAlert(alerts, config.minHailSizeIn);
          if (!match) continue;

          const occurredAt = new Date(match.alert.onset ?? match.alert.effective ?? new Date());
          const when = Number.isNaN(occurredAt.getTime()) ? new Date() : occurredAt;
          const area = match.alert.areaDesc || `ZIP ${zip}`;

          return {
            fired: true,
            title: `Hail reported near ${zip}`,
            summary: `${match.hailSizeIn.toFixed(2)} inch hail is active near ${area}. Roof work demand may rise in the service area you watch.`,
            details: {
              zip,
              area,
              event: match.alert.event,
              hailSizeIn: match.hailSizeIn,
              thresholdIn: config.minHailSizeIn,
              headline: match.alert.headline,
              expires: match.alert.expires,
              source: 'National Weather Service alerts',
            },
            occurredAt: when,
          };
        }

        return {
          fired: false,
          reason: `no active hail alerts at or above ${config.minHailSizeIn} inch`,
        };
      } catch (err) {
        logger.warn(
          { err, subscriptionId: ctx.subscriptionId, signalType: 'hail' },
          '[signals] hail upstream unavailable',
        );
        return {
          fired: false,
          reason: 'hail upstream unavailable',
        };
      }
    },
  },
};
