import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const NODE_ENV = (process.env.NODE_ENV ?? 'development') as 'development' | 'production' | 'test';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

// Constraints tighten in production:
//   - SESSION_SECRET min length jumps from 1 -> 32
//   - MONGODB_URI / CLIENT_ORIGIN must be explicitly provided (no localhost defaults)
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),

  MONGODB_URI: isProd
    ? z.string().url().or(z.string().startsWith('mongodb'))
    : z.string().min(1).default('mongodb://127.0.0.1:27017/b2b_mailers'),

  CLIENT_ORIGIN: isProd ? z.string().url() : z.string().min(1).default('http://localhost:5173'),

  COOKIE_DOMAIN: z.string().default(''),

  SESSION_SECRET: isProd
    ? z.string().min(32, 'SESSION_SECRET must be at least 32 characters in production')
    : z.string().min(1).default('dev-insecure-secret-change-me'),

  SESSION_NAME: z.string().min(1).default('b2bm.sid'),

  SENDGRID_API_KEY: z.string().default(''),
  SENDGRID_FROM: z.string().default(''),

  // Hard kill-switch for transactional email. When 'true', `sendMail`
  // short-circuits before touching SendGrid — useful for local testing
  // (register / forgot-password flows) before a SendGrid sender is
  // verified, and for staging environments where you don't want real
  // email going out. Wins over `SENDGRID_API_KEY`, so leaving creds
  // configured is fine. Default 'false' so prod behavior is unchanged.
  EMAIL_DISABLED: z.enum(['true', 'false']).default('false'),

  // --- AI / OpenAI -----------------------------------------------------------
  // The runtime for the four AI surfaces (email enrichment, mailer
  // recommender, AI signal providers, mailer designer). All four import
  // from src/services/ai/ which is the only place the OpenAI SDK is used.
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),

  // Hard kill-switch. 'true' suppresses every AI call regardless of
  // OPENAI_API_KEY presence. Each AI feature has a typed graceful
  // fallback so flipping this never breaks user-facing flows.
  AI_DISABLED: z.enum(['true', 'false']).default('false'),

  // Daily token cap shared across every AI feature. Prevents a runaway
  // loop / pathological prompt from draining spend. Default ~2M tokens
  // is generous for the volumes we expect at launch; tune in prod.
  AI_DAILY_TOKEN_CAP: z.coerce.number().int().nonnegative().default(2_000_000),

  // Optional: persist every AI call to the `ai_calls` Mongo collection
  // for analytics / cost attribution. Off by default — pino logs are
  // usually enough.
  AI_PERSIST_TRACES: z.enum(['true', 'false']).default('false'),

  // --- Weather upstreams -----------------------------------------------------
  // NWS asks API clients to identify themselves with a contact URL/email in
  // User-Agent. Keep a useful dev default, but make production explicitly set it.
  NWS_USER_AGENT: isProd
    ? z.string().min(10, 'NWS_USER_AGENT must identify the app and contact in production')
    : z.string().min(1).default('RevenueRadar/0.1 (local-dev)'),

  // Public upstream base URLs. These are env-driven so tests/staging can point
  // at a stub server without changing provider code.
  NWS_API_BASE_URL: z.string().url().default('https://api.weather.gov'),
  ZIP_GEOCODE_BASE_URL: z.string().url().default('https://api.zippopotam.us'),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().max(30_000).default(8_000),

  // Email design — deployment-specific overrides.
  // The product name itself is NOT here; it lives in src/config/brand.ts.
  EMAIL_LOGO_URL: z.string().default(''),
  EMAIL_SUPPORT_ADDRESS: z.string().default(''),

  PUBLIC_APP_URL: z.string().url().default('http://localhost:5173'),

  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default(isTest ? 'silent' : 'info'),

  AUTO_INDEX: z.enum(['true', 'false']).default(isProd ? 'false' : 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Use stderr directly — logger isn't initialized yet.
  console.error('[env] invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  process.exit(1);
}

const data = parsed.data;

export const env = {
  ...data,
  NODE_ENV,
  isProd,
  isTest,
  autoIndex: data.AUTO_INDEX === 'true',
  emailDisabled: data.EMAIL_DISABLED === 'true',
  aiDisabled: data.AI_DISABLED === 'true',
  aiPersistTraces: data.AI_PERSIST_TRACES === 'true',
} as const;

export type Env = typeof env;
