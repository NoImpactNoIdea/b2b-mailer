import { z } from 'zod';

/**
 * Atoms that more than one signal definition reuses.
 *
 * Today every signal cares about the same thing for "where do I run?":
 * a list of US ZIP codes. Defining it once keeps validation behavior
 * identical across signals (cap of 50, dedupe, trim, exact 5 digits)
 * so users get the same shape of error no matter which mailer they're
 * configuring.
 */

const zip = z
  .string()
  .trim()
  .regex(/^\d{5}$/, 'ZIP must be exactly 5 digits.');

/**
 * Service area = a list of US ZIPs the user wants this signal watched in.
 * Capped at 50 to bound dispatcher work; deduped silently.
 */
export const serviceAreaZipsSchema = z
  .array(zip)
  .min(1, 'Add at least one ZIP code.')
  .max(50, 'Cap of 50 ZIPs per subscription.')
  .transform((arr) => Array.from(new Set(arr)));
