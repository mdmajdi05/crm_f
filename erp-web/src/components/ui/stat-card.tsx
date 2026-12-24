import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

const tones = {
  brand: "text-[var(--ds-accent)]",
  success: "text-success-600",
  warning: "text-warning-600",
  danger: "text-danger-600",
  info: "text-info-600",
  neutral: "text-muted",
} as const;

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: keyof typeof tones;
}

export function StatCard({ label, value, hint, icon: Icon, tone = "brand" }: StatCardProps) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-muted">{label}</p>
        <Icon className={cn("size-4 shrink-0", tones[tone])} aria-hidden="true" />
      </div>
      <p className="mt-3 font-display text-3xl leading-none text-ink">{value}</p>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}
