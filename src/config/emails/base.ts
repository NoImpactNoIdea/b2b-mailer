/**
 * The email subsystem's foundation. Owns:
 *
 *   1. The SendGrid client.       sgMail.setApiKey is called EXACTLY ONCE,
 *      at module load. The configured `sgMail` is re-exported for domain
 *      *Emails.ts files. A graceful `sendMail()` wrapper is also exported
 *      so dev environments without SENDGRID_API_KEY don't crash.
 *   2. EmailTemplatesConfig.      A single token object (colors, fonts,
 *      spacing, radii, app name, support email, etc.) — the source of truth
 *      for the email design system.
 *   3. Shared chrome.             generateHeader / generateFooter return
 *      consistent HTML strings interpolated from tokens. wrapEmailHtml
 *      assembles the full HTML document so each template only writes its
 *      unique body markup.
 *   4. Shared style constants.    When two or more templates use the same
 *      visual atom (button, muted text, eyebrow label, code block) the
 *      style string is extracted here and imported. NO copy-paste of long
 *      style="..." attributes between templates.
 *
 * IMPORT RULE
 * -----------
 *  - Files INSIDE `src/config/emails/` (any `*Emails.ts` and the barrels)
 *    import from `./base` (or `../base`).
 *  - Files OUTSIDE `src/config/emails/` (services, controllers, routes,
 *    workers, scripts) MUST NOT import this module — they import named
 *    `send*` helpers from `src/config/emails` (the public barrel).
 *
 * `architecture.test.ts` enforces both rules in CI.
 */
import sgMail from '@sendgrid/mail';

import { brand } from '../brand';
import { env } from '../env';
import { logger } from '../logger';

// ---------------------------------------------------------------------------
// 1. SendGrid client init — runs once at module load.
// ---------------------------------------------------------------------------

let configured = false;
const ensureConfigured = (): boolean => {
  if (configured) return true;
  if (!env.SENDGRID_API_KEY) return false;
  sgMail.setApiKey(env.SENDGRID_API_KEY);
  configured = true;
  logger.debug('[email] SendGrid client configured');
  return true;
};

// Eagerly try to init. If the key isn't set (common in dev), `sendMail`
// will retry on each call so a `.env` change between processes is enough
// to start sending — no code edit required.
ensureConfigured();

export { sgMail };

// ---------------------------------------------------------------------------
// 2. Graceful send wrapper. Domain *Emails.ts files use this — never sgMail
//    directly — so missing creds become a structured "skipped" result instead
//    of a thrown exception.
// ---------------------------------------------------------------------------

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  /** Plain-text fallback. Strongly recommended for deliverability. */
  text?: string;
  /** Override the default `SENDGRID_FROM`. Rarely needed. */
  from?: string;
  /** SendGrid category tag — used for analytics and event filtering. */
  category?: string;
  /** Free-form metadata persisted on each SendGrid event. */
  customArgs?: Record<string, string>;
}

export type SendMailResult =
  | { ok: true; provider: 'sendgrid'; messageId?: string }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; reason: string };

export const sendMail = async (input: SendMailInput): Promise<SendMailResult> => {
  const from = input.from ?? env.SENDGRID_FROM;

  // Hard kill-switch. Wins over `SENDGRID_API_KEY` so you can keep
  // creds configured and still suppress sends during testing. Logged
  // at info (not warn) because skipping is the *intended* outcome
  // when the flag is on — but we surface enough metadata that flows
  // like "did the welcome email path fire?" stay testable.
  if (env.emailDisabled) {
    logger.info(
      { to: input.to, subject: input.subject, category: input.category },
      '[email] disabled by EMAIL_DISABLED=true; would have sent',
    );
    return {
      ok: false,
      skipped: true,
      reason: 'EMAIL_DISABLED=true; email send skipped',
    };
  }

  if (!env.SENDGRID_API_KEY) {
    return { ok: false, skipped: true, reason: 'SENDGRID_API_KEY not set; email send skipped' };
  }
  if (!from) {
    return { ok: false, skipped: true, reason: 'SENDGRID_FROM not set; email send skipped' };
  }

  ensureConfigured();

  try {
    const [response] = await sgMail.send({
      to: input.to,
      from,
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(input.category ? { categories: [input.category] } : {}),
      ...(input.customArgs ? { customArgs: input.customArgs } : {}),
    });
    const messageId = response.headers?.['x-message-id'] as string | undefined;
    logger.debug(
      { to: input.to, subject: input.subject, category: input.category, messageId },
      '[email] sent',
    );
    return { ok: true, provider: 'sendgrid', messageId };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'unknown send error';
    logger.error({ err, to: input.to, subject: input.subject }, '[email] send failed');
    return { ok: false, skipped: false, reason };
  }
};

// ---------------------------------------------------------------------------
// 3. EmailTemplatesConfig — the design tokens. The single source of truth
//    for every visual decision in every transactional email.
// ---------------------------------------------------------------------------

export interface EmailTemplatesConfig {
  /** App name shown in headers, footers, copyright. */
  appName: string;
  /** Public web origin (used for "manage subscription", "browse catalog" links). */
  publicAppUrl: string;
  /** Optional logo image URL. If null, the header falls back to a text mark. */
  logoUrl: string | null;
  /** Footer "Contact support" mailto target. Optional. */
  supportEmail: string | null;
  /** Default `From:` address for sgMail (mirrored from SENDGRID_FROM). */
  fromAddress: string | null;

  colors: {
    text: string;
    muted: string;
    background: string;
    card: string;
    border: string;
    primary: string;
    primaryText: string;
    success: string;
    danger: string;
    codeBg: string;
  };
  fonts: {
    body: string;
    mono: string;
  };
  spacing: {
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
  borderRadius: string;
  containerWidth: string;
}

const trimTrailingSlash = (s: string) => s.replace(/\/+$/, '');

export const emailTemplatesConfig: EmailTemplatesConfig = {
  appName: brand.name,
  publicAppUrl: trimTrailingSlash(env.PUBLIC_APP_URL),
  logoUrl: env.EMAIL_LOGO_URL || null,
  supportEmail: env.EMAIL_SUPPORT_ADDRESS || env.SENDGRID_FROM || null,
  fromAddress: env.SENDGRID_FROM || null,

  // Email palette is the LIGHT brand canon. Email clients can't toggle
  // themes per recipient, so we always render with the brand defaults.
  // Keep these hex values aligned with the LIGHT block in
  // `frontend/src/index.css` (the values are the same; we hardcode hex
  // here because the email layer can't read CSS variables).
  colors: {
    text: '#1F2933', // brand.charcoal
    muted: '#64748B', // brand.slate
    background: '#F8F5EE', // brand.cream
    card: '#FFFFFF', // surface
    border: '#E5E1D8', // brand.warm-gray
    primary: '#12324A', // brand.navy
    primaryText: '#FFFFFF',
    success: '#2E7D5B', // brand.green (Signal Green)
    danger: '#DC2626', // brand.red
    codeBg: '#F1EFE8', // brand.sand
  },
  fonts: {
    body: '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
  },
  spacing: {
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
  },
  borderRadius: '8px',
  containerWidth: '560px',
};

const t = emailTemplatesConfig;

// ---------------------------------------------------------------------------
// 4. The shared <style> block. ONE string, used by every email via
//    wrapEmailHtml. Tokens are interpolated at module load, so a token
//    change recolors every template at once.
//
//    Most clients (Gmail webmail, Apple Mail, iOS Mail) honor a <style>
//    block on transactional messages. Older Outlook desktop strips it,
//    which is why the critical visual rules are ALSO inlined per-element
//    via the constants in section 5.
// ---------------------------------------------------------------------------

export const baseEmailStyles = `
  body { margin:0; padding:0; background:${t.colors.background}; color:${t.colors.text}; font-family:${t.fonts.body}; line-height:1.5; }
  a { color:${t.colors.text}; }
  .email-container { max-width:${t.containerWidth}; margin:0 auto; padding:${t.spacing.lg} ${t.spacing.md}; }
  .email-header { padding:${t.spacing.md} 0; }
  .email-header__brand { font-size:14px; color:${t.colors.muted}; text-transform:uppercase; letter-spacing:.06em; font-weight:600; }
  .email-header__logo { height:32px; width:auto; display:block; }
  .email-card { background:${t.colors.card}; border:1px solid ${t.colors.border}; border-radius:${t.borderRadius}; padding:${t.spacing.lg}; }
  .email-h1 { margin:0 0 12px 0; font-size:22px; line-height:1.3; }
  .email-eyebrow { margin:0 0 8px 0; font-size:13px; color:${t.colors.muted}; text-transform:uppercase; letter-spacing:.04em; font-weight:600; }
  .email-button { display:inline-block; padding:10px 18px; border-radius:${t.borderRadius}; background:${t.colors.primary}; color:${t.colors.primaryText}; text-decoration:none; font-weight:500; }
  .email-muted { color:${t.colors.muted}; font-size:13px; }
  .email-detail-list { margin:0; padding-left:18px; color:${t.colors.text}; font-size:14px; }
  .email-code-block { display:inline-block; padding:8px 12px; border-radius:6px; background:${t.colors.codeBg}; color:${t.colors.text}; font-family:${t.fonts.mono}; font-size:13px; word-break:break-all; }
  .email-divider { border:0; border-top:1px solid ${t.colors.border}; margin:${t.spacing.lg} 0; }
  .email-footer { padding:${t.spacing.md} 0; text-align:center; color:${t.colors.muted}; font-size:12px; }
  .email-footer a { color:${t.colors.muted}; }
`.trim();

// ---------------------------------------------------------------------------
// 5. Shared per-element style constants. When the SAME long style="..." would
//    otherwise be copy-pasted across templates, extract it here and import.
//    Two or more emails using one of these constants is the trigger to add
//    or update an entry in this section.
// ---------------------------------------------------------------------------

/** Primary call-to-action link styled as a button. Used by passwordReset + welcome. */
export const linkButtonStyle =
  `display:inline-block;padding:10px 18px;border-radius:${t.borderRadius};` +
  `background:${t.colors.primary};color:${t.colors.primaryText};` +
  `text-decoration:none;font-weight:500`;

/** Small, low-contrast paragraph (legal-ish footnotes inside the card). Used everywhere. */
export const mutedTextStyle = `color:${t.colors.muted};font-size:13px`;

/** Uppercase contextual label above the H1 (e.g. mailer name, "You're in"). */
export const eyebrowStyle =
  `margin:0 0 8px 0;font-size:13px;color:${t.colors.muted};` +
  `text-transform:uppercase;letter-spacing:.04em;font-weight:600`;

/** Single H1 styling so every email's primary heading is visually identical. */
export const headingStyle = `margin:0 0 12px 0;font-size:22px;line-height:1.3`;

/** Inline monospace block for URLs / tokens / codes. */
export const codeBlockStyle =
  `display:inline-block;padding:8px 12px;border-radius:6px;` +
  `background:${t.colors.codeBg};color:${t.colors.text};` +
  `font-family:${t.fonts.mono};font-size:13px;word-break:break-all`;

/** Hairline rule. */
export const dividerStyle = `border:0;border-top:1px solid ${t.colors.border};margin:${t.spacing.lg} 0`;

// ---------------------------------------------------------------------------
// 6. Chrome — generateHeader, generateFooter, wrapEmailHtml — and the escape
//    helpers templates need.
// ---------------------------------------------------------------------------

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );

export const escapeAttr = escapeHtml;

/**
 * Top-of-email logo strip. If a logo URL is configured we render the image;
 * otherwise we render the app name as a text mark. Either way the structural
 * markup is consistent so clients lay it out identically.
 */
export const generateHeader = (): string => {
  const inner = t.logoUrl
    ? `<img class="email-header__logo"
            src="${escapeAttr(t.logoUrl)}"
            alt="${escapeAttr(t.appName)}"
            style="height:32px;width:auto;display:block" />`
    : `<span class="email-header__brand"
             style="font-size:14px;color:${t.colors.muted};text-transform:uppercase;letter-spacing:.06em;font-weight:600">
        ${escapeHtml(t.appName)}
      </span>`;

  return `
    <div class="email-header" style="padding:${t.spacing.md} 0">
      <a href="${escapeAttr(t.publicAppUrl)}" style="text-decoration:none;color:${t.colors.text}">
        ${inner}
      </a>
    </div>
  `.trim();
};

/**
 * Footer with optional support link, app home link, and copyright. Same
 * shape across every email so users get a consistent foot to scan.
 */
export const generateFooter = (): string => {
  const year = new Date().getUTCFullYear();
  const supportLink = t.supportEmail
    ? `<a href="mailto:${escapeAttr(t.supportEmail)}"
          style="color:${t.colors.muted}">Contact support</a>`
    : '';
  const homeLink = `<a href="${escapeAttr(t.publicAppUrl)}"
                       style="color:${t.colors.muted}">${escapeHtml(t.appName)}</a>`;
  const links = [supportLink, homeLink].filter(Boolean).join(' &middot; ');

  return `
    <div class="email-footer"
         style="padding:${t.spacing.md} 0;text-align:center;color:${t.colors.muted};font-size:12px">
      <p style="margin:0 0 4px 0">${links}</p>
      <p style="margin:0">&copy; ${year} ${escapeHtml(t.appName)}</p>
    </div>
  `.trim();
};

export interface WrapEmailHtmlOptions {
  /** The unique-to-this-email body HTML. The chrome (header/footer/style) is added here. */
  bodyHtml: string;
  /** Optional preheader: hidden hint shown by mail clients in the inbox preview. */
  preheader?: string;
  /** Optional <title>; rarely visible but good practice. */
  title?: string;
}

/**
 * Single function that produces the full email HTML document. Each template
 * builds ONLY its body HTML and calls this. The header, footer, preheader,
 * and shared <style> block are produced exactly once, here.
 */
export const wrapEmailHtml = ({
  bodyHtml,
  preheader,
  title,
}: WrapEmailHtmlOptions): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(title ?? t.appName)}</title>
    <style>${baseEmailStyles}</style>
  </head>
  <body style="margin:0;padding:0;background:${t.colors.background};color:${t.colors.text};font-family:${t.fonts.body};line-height:1.5">
    ${
      preheader
        ? `<div style="display:none;max-height:0;overflow:hidden;color:transparent;visibility:hidden">${escapeHtml(preheader)}</div>`
        : ''
    }
    <div class="email-container"
         style="max-width:${t.containerWidth};margin:0 auto;padding:${t.spacing.lg} ${t.spacing.md}">
      ${generateHeader()}
      <div class="email-card"
           style="background:${t.colors.card};border:1px solid ${t.colors.border};border-radius:${t.borderRadius};padding:${t.spacing.lg}">
        ${bodyHtml}
      </div>
      ${generateFooter()}
    </div>
  </body>
</html>`;
