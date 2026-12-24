import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "default" | "neutral" | "brand" | "success" | "danger" | "warning" | "info";

const tones: Record<BadgeTone, string> = {
  default: "bg-subtle text-muted ring-line",
  neutral: "bg-subtle text-muted ring-line",
  brand: "bg-[var(--ds-accent-soft)] text-[var(--ds-accent)] ring-[var(--ds-accent-border)]",
  success: "bg-success-50 text-success-700 ring-success-100",
  danger: "bg-danger-50 text-danger-700 ring-danger-100",
  warning: "bg-warning-50 text-warning-700 ring-warning-100",
  info: "bg-info-50 text-info-700 ring-info-100",
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}

export function Badge({ tone = "neutral", children, className, dot = false }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize leading-5 ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
