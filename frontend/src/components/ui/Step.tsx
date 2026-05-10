import type { ReactNode } from 'react';

interface StepProps {
  /** 1-indexed step number; rendered as zero-padded amber numeral. */
  n: number;
  title: string;
  body: ReactNode;
}

/**
 * A single "How it works" step. Numbered amber to keep the brand's accent
 * meaning ("a signal fires") visible even in the marketing copy.
 */
export const Step = ({ n, title, body }: StepProps) => (
  <div className="flex gap-4">
    <span
      aria-hidden="true"
      className="font-display w-10 shrink-0 text-[1.65rem] font-bold leading-none text-accent"
    >
      {String(n).padStart(2, '0')}
    </span>
    <div>
      <h3 className="font-display mb-1 text-lg font-semibold text-foreground">{title}</h3>
      <p className="leading-relaxed text-foreground/80">{body}</p>
    </div>
  </div>
);
