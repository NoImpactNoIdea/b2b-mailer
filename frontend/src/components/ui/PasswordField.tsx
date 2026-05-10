import { Eye, EyeOff } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  name?: string;
  autoComplete?: string;
  helpText?: string;
  errorText?: string;
  required?: boolean;
}

/**
 * Password input with an eye-toggle that swaps between masked and visible
 * text. The toggle is announced via `aria-pressed` and the icon is purely
 * decorative.
 */
export const PasswordField = ({
  id,
  label,
  value,
  onChange,
  name,
  autoComplete,
  helpText,
  errorText,
  required,
}: PasswordFieldProps) => {
  const [show, setShow] = useState(false);
  const helperId = errorText ? `${id}-error` : helpText ? `${id}-help` : undefined;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={errorText ? true : undefined}
          aria-describedby={helperId}
          className="input pr-11"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {show ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
      </div>
      {errorText ? (
        <p id={helperId} className="mt-1.5 text-sm text-destructive">
          {errorText}
        </p>
      ) : helpText ? (
        <p id={helperId} className="mt-1.5 text-sm text-muted-foreground">
          {helpText}
        </p>
      ) : null}
    </div>
  );
};
