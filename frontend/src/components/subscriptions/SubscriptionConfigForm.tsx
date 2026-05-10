import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { SignalType } from '../../api/mailers';
import { ZipChipInput } from '../ui/ZipChipInput';
import { actions } from '../../lib/copy';

/**
 * Configure a subscription. The form's job is to produce a config object
 * that matches the corresponding Zod schema in
 * `src/services/signals/definitions/<type>.ts` on the backend.
 *
 * For every signal type the layout is the same:
 *   - top: ZIP service area (shared across all signals)
 *   - middle: signal-specific threshold(s)
 *
 * The output shape is intentionally generic (`Record<string, unknown>`)
 * because the backend validates it. Type-narrowing here would just create
 * two sources of truth.
 *
 * Adding a new signal: add one literal to `SignalType` in
 * `api/mailers.ts`, an entry in `signalPresentation.ts`, the per-signal
 * fields you need to `FormState` below, a case in the submit switch,
 * and a `<Field>` block in the JSX. Keep all signal branches grouped so
 * the file scans top-to-bottom.
 */

export type ConfigShape = Record<string, unknown>;

interface Props {
  signalType: SignalType;
  /** When editing, the existing config to seed defaults from. */
  initialConfig?: ConfigShape | null;
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (config: ConfigShape) => void;
  onCancel?: () => void;
  /**
   * Fires whenever the internal form state changes. Used by the parent to
   * render a live email preview alongside the form. The state is opaque to
   * the parent — pass it back to <EmailPreview /> directly.
   */
  onStateChange?: (state: FormState) => void;
}

interface FormState {
  signalType: SignalType;
  zips: string[];
  // Generic threshold fields. Only the keys relevant to the active signal
  // are read by the submit handler.
  hailSizeIn: number;
  freezeTempF: number;
  freezeDurationHours: number;
  mockMinScore: number;
}

const buildInitialState = (signalType: SignalType, cfg?: ConfigShape | null): FormState => {
  const c = (cfg ?? {}) as Partial<{
    zips: string[];
    minHailSizeIn: number;
    thresholdTempF: number;
    durationHours: number;
    minScore: number;
  }>;
  return {
    signalType,
    zips: Array.isArray(c.zips) ? c.zips.filter((z) => /^\d{5}$/.test(z)) : [],
    hailSizeIn: typeof c.minHailSizeIn === 'number' ? c.minHailSizeIn : 1,
    freezeTempF: typeof c.thresholdTempF === 'number' ? c.thresholdTempF : 28,
    freezeDurationHours: typeof c.durationHours === 'number' ? c.durationHours : 4,
    mockMinScore: typeof c.minScore === 'number' ? c.minScore : 0.5,
  };
};

const Field = ({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div>
    {htmlFor ? (
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
    ) : (
      <span className="label">{label}</span>
    )}
    {children}
    {hint ? <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p> : null}
  </div>
);

const NumberField = ({
  id,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
}: {
  id: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) => (
  <div className="flex items-center gap-2">
    <input
      id={id}
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      min={min}
      max={max}
      step={step}
      className="input w-32"
    />
    {unit ? <span className="font-medium text-foreground">{unit}</span> : null}
  </div>
);

export const SubscriptionConfigForm = ({
  signalType,
  initialConfig,
  submitting,
  submitLabel = actions.turnOn,
  onSubmit,
  onCancel,
  onStateChange,
}: Props) => {
  const [state, setState] = useState<FormState>(() => buildInitialState(signalType, initialConfig));
  const [error, setError] = useState<string | null>(null);

  // Mirror state changes upward so the parent can render a live preview.
  useEffect(() => {
    onStateChange?.(state);
  }, [state, onStateChange]);

  // Re-seed the form if signalType actually changes between renders
  // (rare — the page replaces the whole form when navigating).
  useEffect(() => {
    setState(buildInitialState(signalType, initialConfig));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalType]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setState((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (state.zips.length === 0) {
      setError('Add at least one ZIP code.');
      return;
    }

    let config: ConfigShape;
    switch (signalType) {
      case 'mock':
        config = { zips: state.zips, minScore: state.mockMinScore };
        break;
      case 'hail':
        config = { zips: state.zips, minHailSizeIn: state.hailSizeIn };
        break;
      case 'freeze':
        config = {
          zips: state.zips,
          thresholdTempF: state.freezeTempF,
          durationHours: state.freezeDurationHours,
        };
        break;
      default:
        config = { zips: state.zips };
    }

    onSubmit(config);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Service area */}
      <Field
        label="Service area"
        hint="Enter every ZIP you cover. Press Enter or comma after each one. Up to 50."
      >
        <ZipChipInput
          value={state.zips}
          onChange={(next) => set('zips', next)}
          ariaLabel="ZIP codes for this signal"
        />
      </Field>

      {/* Signal-specific thresholds */}
      {signalType === 'hail' ? (
        <Field
          label="Trigger when hail is at least"
          htmlFor="hail-size"
          hint="Quarter ≈ 1.00″, ping-pong ball ≈ 1.50″, golf ball ≈ 1.75″."
        >
          <NumberField
            id="hail-size"
            value={state.hailSizeIn}
            onChange={(n) => set('hailSizeIn', n)}
            min={0.25}
            max={4}
            step={0.25}
            unit="inches"
          />
        </Field>
      ) : null}

      {signalType === 'freeze' ? (
        <>
          <Field label="Trigger below" htmlFor="freeze-temp">
            <NumberField
              id="freeze-temp"
              value={state.freezeTempF}
              onChange={(n) => set('freezeTempF', n)}
              min={-30}
              max={50}
              unit="°F"
            />
          </Field>
          <Field
            label="Sustained for at least"
            htmlFor="freeze-duration"
            hint="Pipes typically at risk after 4+ hours below freezing."
          >
            <NumberField
              id="freeze-duration"
              value={state.freezeDurationHours}
              onChange={(n) => set('freezeDurationHours', n)}
              min={1}
              max={72}
              unit="hours"
            />
          </Field>
        </>
      ) : null}

      {signalType === 'mock' ? (
        <Field
          label="Mock score threshold"
          htmlFor="mock-score"
          hint="Higher = fewer alerts. 0 fires every day; 1 never fires."
        >
          <NumberField
            id="mock-score"
            value={state.mockMinScore}
            onChange={(n) => set('mockMinScore', n)}
            min={0}
            max={1}
            step={0.05}
          />
        </Field>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
};

export type { FormState as SubscriptionConfigFormState };
