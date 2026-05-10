interface Tab<TValue extends string> {
  value: TValue;
  label: string;
  count?: number;
}

interface TabFilterProps<TValue extends string> {
  tabs: ReadonlyArray<Tab<TValue>>;
  value: TValue;
  onChange: (next: TValue) => void;
  /** Accessible label for the tablist. */
  ariaLabel?: string;
}

/**
 * Pill-shaped tab row. Used by the catalog page to filter mailers by
 * vertical. Keyboard-accessible via the underlying buttons; the parent owns
 * the active state.
 */
export const TabFilter = <TValue extends string>({
  tabs,
  value,
  onChange,
  ariaLabel = 'Filter',
}: TabFilterProps<TValue>) => (
  <div role="tablist" aria-label={ariaLabel} className="flex flex-wrap gap-2">
    {tabs.map((tab) => {
      const active = tab.value === value;
      return (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.value)}
          className={
            'inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background ' +
            (active
              ? 'bg-primary text-primary-foreground'
              : 'bg-surface text-foreground hover:bg-muted')
          }
        >
          {tab.label}
          {tab.count != null ? <span className="font-medium opacity-65">{tab.count}</span> : null}
        </button>
      );
    })}
  </div>
);
