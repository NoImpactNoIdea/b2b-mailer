/**
 * Public AI barrel.
 *
 * Routes / services / dispatcher / scripts import ONLY from this file.
 * Reaching into `./openaiClient`, `./runChat`, etc. directly is blocked
 * by `architecture.test.ts` so we keep one supported surface.
 *
 * Tip: if you find yourself wanting an export that isn't here, add it
 * here. Don't import the internal module.
 */

export { runChat } from './runChat';
export type { RunChatOptions } from './runChat';

export { chargeTokens, readBudgetSnapshot } from './budget';
export type { ChargeResult, ChargeOk, ChargeRejected } from './budget';

export { enrichSignalEmail } from './emailEnricher';
export type { EnrichInput, EnrichOk, EnrichResult, EnrichSkipped } from './emailEnricher';

export { recommendMailers } from './mailerRecommender';
export type { RecommendInput, RecommendResult, RecommendedMailer } from './mailerRecommender';

export { designMailerDraft } from './mailerDesigner';
export type {
  DesignerInput,
  DesignerOk,
  DesignerFailed,
  DesignerResult,
  MailerDesignerDraft,
} from './mailerDesigner';

export type {
  AIFeature,
  AIMessage,
  AIRunResult,
  AIRunStop,
  AIToolCallTrace,
  AIToolDefinition,
} from './types';
