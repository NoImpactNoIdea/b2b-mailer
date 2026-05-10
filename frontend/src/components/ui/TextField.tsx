import type { ChangeEvent, HTMLInputTypeAttribute, InputHTMLAttributes } from 'react';

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  type?: HTMLInputTypeAttribute;
  name?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  helpText?: string;
  errorText?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * Labeled text input. Wraps the project's `.input` / `.label` styles so
 * forms stay visually consistent. Use `errorText` to surface inline
 * validation; the field becomes `aria-invalid` automatically.
 */
export const TextField = ({
  id,
  label,
  value,
  onChange,
  type = 'text',
  name,
  placeholder,
  autoComplete,
  inputMode,
  helpText,
  errorText,
  required,
  disabled,
}: TextFieldProps) => {
  const helperId = errorText ? `${id}-error` : helpText ? `${id}-help` : undefined;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        disabled={disabled}
        aria-invalid={errorText ? true : undefined}
        aria-describedby={helperId}
        className="input"
      />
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
