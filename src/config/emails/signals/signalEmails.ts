/**
 * Signals-domain transactional emails. The dispatcher fires these when a
 * signal provider returns `{ fired: true }` for an active subscription.
 *
 * Same import rule as `authEmails.ts`: import from `../base` only. Reuses
 * the SAME shared style constants the auth domain uses, which is the whole
 * point — when you reuse styles, you import them; you don't re-define them.
 */
import {
  emailTemplatesConfig as t,
  escapeAttr,
  escapeHtml,
  sendMail,
  type SendMailResult,
  dividerStyle,
  eyebrowStyle,
  headingStyle,
  mutedTextStyle,
  wrapEmailHtml,
} from '../base';

export interface SendSignalAlertEmailInput {
  to: string;
  recipientName?: string;
  mailerName: string;
  mailerSlug: string;
  title: string;
  summary: string;
  details?: Record<string, unknown>;
  manageUrl: string;
  occurredAt?: Date;
}

export const sendSignalAlertEmail = async (
  input: SendSignalAlertEmailInput,
): Promise<SendMailResult> => {
  const subject = `[${input.mailerName}] ${input.title}`;
  const greeting = input.recipientName ? `Hi ${input.recipientName},` : 'Hi,';
  const when = (input.occurredAt ?? new Date()).toUTCString();
  const preheader = input.summary;

  const detailLines = input.details
    ? Object.entries(input.details).map(([k, v]) => `${k}: ${formatValue(v)}`)
    : [];

  const text = [
    greeting,
    '',
    input.summary,
    '',
    `Detected: ${when}`,
    ...(detailLines.length ? ['', 'Details:', ...detailLines.map((l) => `  - ${l}`)] : []),
    '',
    `Manage your subscription: ${input.manageUrl}`,
  ].join('\n');

  const detailsHtml = detailLines.length
    ? `<ul class="email-detail-list" style="margin:0;padding-left:18px;color:${t.colors.text};font-size:14px">${detailLines
        .map((l) => `<li>${escapeHtml(l)}</li>`)
        .join('')}</ul>`
    : '';

  const bodyHtml = `
    <p class="email-eyebrow" style="${eyebrowStyle}">${escapeHtml(input.mailerName)}</p>
    <h1 class="email-h1" style="${headingStyle}">${escapeHtml(input.title)}</h1>
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(input.summary)}</p>
    <p class="email-muted" style="${mutedTextStyle}">Detected: ${escapeHtml(when)}</p>
    ${detailsHtml}
    <hr class="email-divider" style="${dividerStyle}" />
    <p class="email-muted" style="${mutedTextStyle}">
      <a href="${escapeAttr(input.manageUrl)}" style="color:${t.colors.text}">Manage your subscription</a>
    </p>
  `;

  return sendMail({
    to: input.to,
    subject,
    text,
    html: wrapEmailHtml({ bodyHtml, preheader, title: subject }),
    category: `signals.${input.mailerSlug}`,
    customArgs: { mailerSlug: input.mailerSlug },
  });
};

const formatValue = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};
