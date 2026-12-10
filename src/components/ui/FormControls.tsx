import React from 'react';
import { Search, X } from 'lucide-react';

interface FieldWrapperProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

export function FieldWrapper({ id, label, error, hint, required, children }: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[#172B22]">
        {label}
        {required && (
          <span className="text-[#DC2626] ml-1" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-[#66736A]">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      )}
    </div>
  );
}

const baseInputCls =
  'w-full min-h-12 rounded-xl border border-[#CDD8CC] bg-surface px-3.5 py-2.5 text-base sm:text-sm leading-[1.6] text-ink placeholder:text-muted transition-colors hover:border-[#9CAC9D] focus:border-forest disabled:bg-[#F5F7F4] disabled:cursor-not-allowed';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ id, label, error, hint, required, className = '', ...props }, ref) => {
    const generatedId = React.useId();
    const fieldId = id || generatedId;
    const inputEl = (
      <input
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        className={`${baseInputCls} ${error ? 'border-[#DC2626]' : ''} ${className}`}
        {...props}
      />
    );
    if (!label) return inputEl;
    return (
      <FieldWrapper id={fieldId} label={label} error={error} hint={hint} required={required}>
        {inputEl}
      </FieldWrapper>
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ id, label, error, hint, required, className = '', rows = 3, ...props }, ref) => {
    const generatedId = React.useId();
    const fieldId = id || generatedId;
    const el = (
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        className={`${baseInputCls} min-h-[96px] ${error ? 'border-[#DC2626]' : ''} ${className}`}
        {...props}
      />
    );
    if (!label) return el;
    return (
      <FieldWrapper id={fieldId} label={label} error={error} hint={hint} required={required}>
        {el}
      </FieldWrapper>
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ id, label, error, hint, required, options, className = '', ...props }, ref) => {
    const generatedId = React.useId();
    const fieldId = id || generatedId;
    const el = (
      <select
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        className={`${baseInputCls} ${error ? 'border-[#DC2626]' : ''} ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    );
    if (!label) return el;
    return (
      <FieldWrapper id={fieldId} label={label} error={error} hint={hint} required={required}>
        {el}
      </FieldWrapper>
    );
  }
);
Select.displayName = 'Select';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  className = '',
}: SearchFieldProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-[#66736A] absolute left-3.5 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`${baseInputCls} pl-10 pr-9`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 p-1 rounded-md text-[#66736A] hover:text-[#172B22] hover:bg-[#EAF4E5]"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ id, label, error, className = '', ...props }, ref) => {
    const generatedId = React.useId();
    const fieldId = id || generatedId;
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="inline-flex items-start gap-2.5 cursor-pointer select-none min-h-[32px]">
          <input
            ref={ref}
            id={fieldId}
            type="checkbox"
            className={`mt-0.5 h-5 w-5 rounded border-[#E3E9E2] text-[#205B32] accent-[#205B32] cursor-pointer ${className}`}
            {...props}
          />
          <span className="text-sm text-[#172B22] leading-snug">{label}</span>
        </label>
        {error && (
          <p role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Checkbox.displayName = 'Checkbox';
