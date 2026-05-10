import { z } from 'zod';

// Minimum policy: >= 10 chars, with at least one letter and one number.
// Tune to taste; keep it server-enforced regardless of UI hints.
export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(200, 'Password is too long')
  .refine((v) => /[A-Za-z]/.test(v), 'Password must include a letter')
  .refine((v) => /[0-9]/.test(v), 'Password must include a number');
