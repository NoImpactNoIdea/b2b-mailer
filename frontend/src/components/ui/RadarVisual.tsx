/**
 * The pinging radar SVG used as the hero illustration on the landing page.
 *
 * Pure presentation: no props, no state. Colors are pulled from the navy
 * primary + amber accent so it adapts to brand changes through the theme.
 *
 * The amber dot uses the `.rr-ping` keyframe defined in `index.css`.
 */
export const RadarVisual = () => (
  <svg viewBox="0 0 320 320" className="h-auto w-full max-w-sm" aria-hidden="true">
    <defs>
      <radialGradient id="rr-bg" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="hsl(var(--primary) / 0.06)" />
        <stop offset="100%" stopColor="hsl(var(--primary) / 0)" />
      </radialGradient>
    </defs>
    <circle cx="160" cy="160" r="150" fill="url(#rr-bg)" />
    <circle cx="160" cy="160" r="140" fill="none" stroke="hsl(var(--primary) / 0.12)" />
    <circle cx="160" cy="160" r="100" fill="none" stroke="hsl(var(--primary) / 0.16)" />
    <circle cx="160" cy="160" r="60" fill="none" stroke="hsl(var(--primary) / 0.20)" />
    <circle cx="160" cy="160" r="22" fill="none" stroke="hsl(var(--primary) / 0.25)" />
    <line x1="20" y1="160" x2="300" y2="160" stroke="hsl(var(--primary) / 0.08)" />
    <line x1="160" y1="20" x2="160" y2="300" stroke="hsl(var(--primary) / 0.08)" />
    <line
      x1="160"
      y1="160"
      x2="280"
      y2="100"
      stroke="hsl(var(--primary) / 0.18)"
      strokeWidth="1.5"
    />
    <circle cx="225" cy="105" r="6" fill="hsl(var(--accent))" />
    <circle
      cx="225"
      cy="105"
      r="6"
      fill="none"
      stroke="hsl(var(--accent))"
      strokeWidth="1.5"
      className="rr-ping"
    />
  </svg>
);
