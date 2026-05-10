import type { ReactNode } from 'react';
import { Brandmark } from '../ui/Brandmark';
import type { SubscriptionConfigFormState } from './SubscriptionConfigForm';
import type { Mailer } from '../../api/mailers';

/**
 * Renders a non-interactive preview of the email this subscription would
 * send when its signal fires. Pure presentation — the real email template
 * lives server-side in `src/config/emails/`. This is "what does the alert
 * roughly look like" copy so users can sanity-check their thresholds.
 *
 * Adding a new signal: extend `SubscriptionConfigForm`'s `FormState`
 * with the new fields, then add a `case` below that returns
 * `{ subject, body }`. The preview is intentionally optimistic — it
 * shows what the alert WOULD look like, using user-visible thresholds
 * plus a small fudge so the numbers feel realistic.
 */

const PreviewDl = ({ rows }: { rows: ReadonlyArray<[string, ReactNode]> }) => (
  <dl className="grid gap-x-5 gap-y-1.5 border-y border-border py-3 text-sm [grid-template-columns:max-content_1fr]">
    {rows.map(([k, v]) => (
      <div className="contents" key={k}>
        <dt className="text-muted-foreground">{k}</dt>
        <dd className="font-medium text-foreground">{v}</dd>
      </div>
    ))}
  </dl>
);

const buildPreview = (
  mailer: Mailer,
  state: SubscriptionConfigFormState,
): { subject: string; body: ReactNode } => {
  const sample = state.zips[0] ?? '[your ZIP]';
  switch (state.signalType) {
    case 'hail': {
      const reported = (state.hailSizeIn + 0.25).toFixed(2);
      return {
        subject: `Hail confirmed in ${sample} — ${reported}″ stones reported`,
        body: (
          <>
            <p>Hail confirmed in your service area.</p>
            <p>
              A storm dropped <strong>{reported}″</strong>+ stones in <strong>{sample}</strong> at
              2:14 PM local time.
            </p>
            <PreviewDl
              rows={[
                ['Reported size', `${reported}″`],
                ['ZIPs affected', sample],
                ['Time', 'Today, 2:14 PM'],
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Triggered because <strong>{mailer.name}</strong> fires when hail ≥{' '}
              <strong>{state.hailSizeIn.toFixed(2)}″</strong> hits{' '}
              {state.zips.length ? state.zips.join(', ') : 'your area'}.
            </p>
          </>
        ),
      };
    }
    case 'freeze': {
      const forecastLow = state.freezeTempF - 4;
      const forecastDur = state.freezeDurationHours + 2;
      return {
        subject: `Freeze warning for ${sample} — ${forecastLow}°F forecast tonight`,
        body: (
          <>
            <p>Freeze warning in your service area.</p>
            <p>
              A hard freeze is forecast for <strong>{sample}</strong> tonight. Lows expected to drop
              below your threshold for several hours.
            </p>
            <PreviewDl
              rows={[
                ['Forecast low', `${forecastLow}°F`],
                [`Hours below ${state.freezeTempF}°F`, `${forecastDur} hours`],
                ['ZIPs affected', sample],
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Triggered because <strong>{mailer.name}</strong> fires below{' '}
              <strong>{state.freezeTempF}°F</strong> for{' '}
              <strong>{state.freezeDurationHours}+ hours</strong>.
            </p>
          </>
        ),
      };
    }
    case 'mock':
    default:
      return {
        subject: `${mailer.name}: signal fired in ${sample}`,
        body: (
          <>
            <p>Demo signal fired in your service area.</p>
            <PreviewDl
              rows={[
                ['ZIPs affected', sample],
                ['Threshold', state.mockMinScore.toFixed(2)],
              ]}
            />
          </>
        ),
      };
  }
};

interface EmailPreviewProps {
  mailer: Mailer;
  state: SubscriptionConfigFormState;
  toEmail: string;
}

export const EmailPreview = ({ mailer, state, toEmail }: EmailPreviewProps) => {
  const { subject, body } = buildPreview(mailer, state);
  return (
    <aside className="card flex flex-col gap-4 bg-muted/40" aria-label="Email preview">
      <header className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <Brandmark />
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Preview
        </span>
      </header>
      <div className="text-sm">
        <p className="text-muted-foreground">
          To <span className="text-foreground">{toEmail}</span>
        </p>
        <p className="mt-1 font-display text-base font-semibold text-foreground">{subject}</p>
      </div>
      <div className="space-y-3 text-foreground">{body}</div>
      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        This is a preview. Real alerts come straight to your inbox.
      </p>
    </aside>
  );
};
