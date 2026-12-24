"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: ReactNode;
  description?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className, id, ...props },
  ref,
) {
  return (
    <label
      htmlFor={id}
      className={cn("flex cursor-pointer items-start gap-2.5 text-sm", className)}
    >
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 rounded border-line-strong accent-[var(--ds-solid)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-focus)] focus-visible:ring-offset-1 focus-visible:ring-offset-surface"
        {...props}
      />
      {label || description ? (
        <span className="leading-tight">
          {label ? <span className="font-medium text-ink">{label}</span> : null}
          {description ? (
            <span className="mt-1 block text-xs leading-relaxed text-muted">{description}</span>
          ) : null}
        </span>
      ) : null}
    </label>
  );
});
