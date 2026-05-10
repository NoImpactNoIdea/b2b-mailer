import { X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

interface ZipChipInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  /** Maximum ZIPs per service area. Mirrors backend cap. */
  max?: number;
  ariaLabel?: string;
}

/**
 * Chip-style 5-digit ZIP input. Type 5 digits, press Enter or comma to commit.
 * Backspace on an empty draft removes the last chip.
 *
 * Validates US 5-digit format on commit, dedupes silently, and respects an
 * optional maximum to match the backend's per-subscription cap.
 */
export const ZipChipInput = ({
  value,
  onChange,
  max = 50,
  ariaLabel = 'ZIP codes',
}: ZipChipInputProps) => {
  const [draft, setDraft] = useState('');

  const addZip = (raw: string) => {
    const cleaned = raw.trim();
    if (!/^\d{5}$/.test(cleaned)) return;
    if (value.includes(cleaned)) return;
    if (value.length >= max) return;
    onChange([...value, cleaned]);
  };

  const removeZip = (z: string) => onChange(value.filter((v) => v !== z));

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (draft) {
        addZip(draft);
        setDraft('');
      }
    } else if (e.key === 'Backspace' && !draft && value.length) {
      removeZip(value[value.length - 1]!);
    }
  };

  return (
    <div
      className="flex min-h-[56px] flex-wrap items-center gap-2 rounded-md border border-input bg-surface px-2.5 py-2"
      aria-label={ariaLabel}
    >
      {value.map((zip) => (
        <span
          key={zip}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 py-0.5 pl-2.5 pr-1 text-sm font-semibold text-primary"
        >
          {zip}
          <button
            type="button"
            onClick={() => removeZip(zip)}
            aria-label={`Remove ${zip}`}
            className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-primary hover:bg-primary/15"
          >
            <X size={11} strokeWidth={2.5} />
          </button>
        </span>
      ))}
      <input
        type="text"
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
        onKeyDown={handleKey}
        onBlur={() => {
          if (draft) {
            addZip(draft);
            setDraft('');
          }
        }}
        placeholder={value.length ? '' : 'Add ZIPs — press Enter'}
        aria-label="Add ZIP code"
        className="min-h-[32px] min-w-[110px] flex-1 border-0 bg-transparent p-0 py-1 text-base text-foreground outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
};
