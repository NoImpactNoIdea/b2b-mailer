interface SignalPillProps {
  /** Human-readable relative time, e.g. "2h ago", "yesterday". */
  when: string;
}

/**
 * Amber pulsing pill. Used to surface "a signal just fired" on subscription
 * cards and dashboards. The amber color is reserved across the brand for
 * exactly this meaning — don't reuse this component for other states.
 */
export const SignalPill = ({ when }: SignalPillProps) => (
  <span className="badge-signal" role="status" aria-label={`Signal fired ${when}`}>
    <span
      aria-hidden="true"
      className="rr-pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-accent"
    />
    Signal fired · {when}
  </span>
);
