/**
 * Auth-domain transactional emails.
 *
 * IMPORT RULE
 * -----------
 * This file imports from `../base` ONLY. It never imports `@sendgrid/mail`
 * directly — `sendMail` from base owns that. To rebrand colors, fonts, or
 * the header/footer markup, edit `base.ts`; this file should not change.
 *
 * Both helpers below share the same primary CTA styling via `linkButtonStyle`
 * — extracted to base.ts because more than one email needs it. When a third
 * auth template needs the same atom, it imports the same constant — no
 * copy-paste of the inline style attribute.
 */
import { brand } from '../../brand';
import {
  emailTemplatesConfig as t,
  escapeAttr,
  escapeHtml,
  sendMail,
  type SendMailResult,
  // shared style constants (extracted to base.ts because >1 email uses them):
  linkButtonStyle,
  mutedTextStyle,
  eyebrowStyle,
  headingStyle,
  codeBlockStyle,
  wrapEmailHtml,
} from '../base';

// ---------------------------------------------------------------------------
// sendPasswordResetEmail
// ---------------------------------------------------------------------------

export interface SendPasswordResetEmailInput {
  to: string;
  recipientName?: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export const sendPasswordResetEmail = async (
  input: SendPasswordResetEmailInput,
): Promise<SendMailResult> => {
  const { to, recipientName, resetUrl, expiresInMinutes = 60 } = input;
  const subject = `Reset your ${t.appName} password`;
  const greeting = recipientName ? `Hi ${recipientName},` : 'Hi,';
  const preheader = `Reset your password. This link expires in ${expiresInMinutes} minutes.`;

  const text = [
    greeting,
    '',
    'We received a request to reset your password. Click the link below to choose a new one:',
    resetUrl,
    '',
    `This link will expire in ${expiresInMinutes} minutes. If you did not request this, you can safely ignore this email.`,
  ].join('\n');

  const bodyHtml = `
    <h1 class="email-h1" style="${headingStyle}">Reset your password</h1>
    <p>${escapeHtml(greeting)}</p>
    <p>We received a request to reset your password. Click the button below to choose a new one:</p>
    <p>
      <a class="email-button" href="${escapeAttr(resetUrl)}" style="${linkButtonStyle}">
        Reset password
      </a>
    </p>
    <p class="email-muted" style="${mutedTextStyle}">Or copy this URL into your browser:</p>
    <p><span class="email-code-block" style="${codeBlockStyle}">${escapeHtml(resetUrl)}</span></p>
    <p class="email-muted" style="${mutedTextStyle}">
      This link will expire in ${expiresInMinutes} minutes. If you didn't request this, you can safely ignore this email.
    </p>
  `;

  return sendMail({
    to,
    subject,
    text,
    html: wrapEmailHtml({ bodyHtml, preheader, title: subject }),
    category: 'auth.password_reset',
  });
};

// ---------------------------------------------------------------------------
// sendWelcomeEmail
//   Reuses linkButtonStyle, mutedTextStyle, eyebrowStyle, headingStyle —
//   all imported from base.ts. NO duplicated style="..." attributes.
// ---------------------------------------------------------------------------

export interface SendWelcomeEmailInput {
  to: string;
  recipientName?: string;
}

export const sendWelcomeEmail = async (input: SendWelcomeEmailInput): Promise<SendMailResult> => {
  const { to, recipientName } = input;
  const greeting = recipientName ? `Welcome, ${recipientName}` : 'Welcome';
  const subject = `Welcome to ${brand.name}`;
  const preheader = brand.tagline;

  // Primary CTA points new users to the catalog so they can pick their first
  // signal right away. The dashboard link is the secondary option for users
  // who want to land on their (initially empty) radar first.
  const browseUrl = `${t.publicAppUrl}/mailers`;
  const dashboardUrl = `${t.publicAppUrl}/dashboard`;

  const text = [
    `${greeting}!`,
    '',
    `${brand.name} — ${brand.tagline}.`,
    '',
    `Your account is ready. Browse the signals that match your trade and turn on alerts: hail strikes for roofers, freeze warnings for plumbers, and more on the way.`,
    '',
    `Browse signals: ${browseUrl}`,
    `Open your radar: ${dashboardUrl}`,
  ].join('\n');

  const bodyHtml = `
    <p class="email-eyebrow" style="${eyebrowStyle}">${escapeHtml(brand.name)}</p>
    <h1 class="email-h1" style="${headingStyle}">${escapeHtml(greeting)}.</h1>
    <p style="font-size:16px;color:${t.colors.text}">
      ${escapeHtml(brand.tagline)}.
    </p>
    <p>
      Your account is ready. Browse the signals that match your trade and turn on alerts — hail strikes for roofers, freeze warnings for plumbers, and more on the way.
    </p>
    <p>
      <a class="email-button" href="${escapeAttr(browseUrl)}" style="${linkButtonStyle}">
        Browse signals
      </a>
    </p>
    <p class="email-muted" style="${mutedTextStyle}">
      Or jump straight to <a href="${escapeAttr(dashboardUrl)}" style="color:${t.colors.text}">your radar</a>.
    </p>
  `;

  return sendMail({
    to,
    subject,
    text,
    html: wrapEmailHtml({ bodyHtml, preheader, title: subject }),
    category: 'auth.welcome',
  });
};
