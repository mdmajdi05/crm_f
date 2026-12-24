"use client";

import { forwardRef, type TextareaHTMLAttributes, useId } from "react";
import { cn } from "@/lib/cn";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const describedBy = error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined;

  return (
    <div className="w-full">
      {label ? (
        <label htmlFor={textareaId} className="mb-1.5 block text-xs font-semibold text-ink">
          {label}
          {props.required ? <span className="ml-1 text-[var(--ds-accent)]">*</span> : null}
        </label>
      ) : null}
      <textarea
        ref={ref}
        id={textareaId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "w-full rounded-lg border bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink shadow-xs transition-[border-color,box-shadow] duration-150 placeholder:text-muted/60 hover:border-line-strong focus:border-[var(--ds-accent)] focus:outline-none focus:ring-4 focus:ring-[var(--ds-accent-soft)] disabled:cursor-not-allowed disabled:bg-subtle",
          error ? "border-danger-600 focus:ring-danger-50" : "border-line-strong",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${textareaId}-error`} role="alert" className="mt-1.5 text-xs text-danger-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${textareaId}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
