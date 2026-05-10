/**
 * The AI subsystem's foundation. Owns the OpenAI client init.
 *
 * Mirrors the pattern of `src/config/emails/base.ts`:
 *
 *   - The `openai` SDK is instantiated EXACTLY ONCE at module load.
 *   - The configured client is exported for `runChat.ts` to consume.
 *   - When `OPENAI_API_KEY` is missing we never throw — `runChat` checks
 *     `getOpenAIClient()` before each call and short-circuits cleanly.
 *
 * IMPORT RULE
 * -----------
 *  - Files INSIDE `src/services/ai/` import from this module directly.
 *  - Files OUTSIDE `src/services/ai/` MUST NOT import this module —
 *    they import named helpers from `src/services/ai` (the public
 *    barrel).
 *
 * `architecture.test.ts` enforces both rules in CI.
 */
import OpenAI from 'openai';

import { env } from '../../config/env';
import { logger } from '../../config/logger';

let client: OpenAI | null = null;
let configured = false;

const ensureConfigured = (): OpenAI | null => {
  if (configured) return client;
  configured = true;
  if (!env.OPENAI_API_KEY) {
    logger.debug('[ai] OPENAI_API_KEY not set; AI features will skip');
    return null;
  }
  client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  logger.debug({ model: env.OPENAI_MODEL }, '[ai] OpenAI client configured');
  return client;
};

ensureConfigured();

/**
 * Returns the OpenAI client when creds are present, or `null` when the
 * subsystem is unconfigured. Callers MUST handle `null` — never throw on
 * missing creds since AI is an opt-in polish layer over a working product.
 */
export const getOpenAIClient = (): OpenAI | null => ensureConfigured();
