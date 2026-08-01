'use client';

import { type ReactNode } from 'react';
import {
  type ControllerRenderProps,
  type FieldError,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { cn } from '@/lib/utils';

interface FormFieldProps<T extends FieldValues> {
  label: string;
  name: Path<T>;
  error?: FieldError;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Generic form field wrapper that provides a label, required indicator,
 * error message, and hint text. Wrap any input component inside it.
 */
function FormField<T extends FieldValues>({
  label,
  name,
  error,
  hint,
  required,
  children,
  className,
}: FormFieldProps<T>) {
  const id = `field-${name}`;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-[var(--color-text)] leading-none">
        {label}
        {required && (
          <span className="ml-0.5 text-[var(--color-error)]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {/* Clone children with the id so inputs auto-associate */}
      <div id={id}>{children}</div>

      {error && (
        <p
          className="text-xs text-[var(--color-error)] flex items-center gap-1"
          role="alert"
          id={`${id}-error`}
        >
          <svg
            className="w-3 h-3 shrink-0"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm-.75 3.75a.75.75 0 0 1 1.5 0v3.5a.75.75 0 0 1-1.5 0v-3.5zm.75 6.5a.875.875 0 1 1 0-1.75.875.875 0 0 1 0 1.75z" />
          </svg>
          {error.message}
        </p>
      )}

      {hint && !error && (
        <p className="text-xs text-[var(--color-text-muted)]" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Utility to extract field props that are compatible with HTML input elements.
 * Strips `ref` issues from react-hook-form's ControllerRenderProps.
 */
function getFieldProps<T extends FieldValues>(field: ControllerRenderProps<T, Path<T>>) {
  return {
    name: field.name,
    value: field.value as string,
    onChange: field.onChange,
    onBlur: field.onBlur,
    ref: field.ref,
  };
}

export { FormField, getFieldProps };
