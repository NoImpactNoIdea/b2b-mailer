import { THEME_META } from './themes';
import { useTheme } from './ThemeProvider';

/**
 * Compact theme switcher. Cycles light → dark → plum → light.
 *
 * The dot uses `bg-primary` so it picks up whichever brand primary is active
 * — a tiny visual hint of what you're switching into next time.
 */
export const ThemeToggle = () => {
  const { theme, cycleTheme } = useTheme();
  const meta = THEME_META[theme];

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className="inline-flex items-center gap-2 rounded-md border border-border bg-surface
                 px-2 py-1.5 text-xs font-medium text-foreground shadow-sm transition
                 hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring
                 focus:ring-offset-2 focus:ring-offset-background sm:px-3"
      aria-label={`Theme: ${meta.label}. Click to switch.`}
      title={meta.description}
    >
      <span aria-hidden className="h-2 w-2 rounded-full bg-primary" />
      <span className="sr-only sm:not-sr-only">{meta.label}</span>
    </button>
  );
};
