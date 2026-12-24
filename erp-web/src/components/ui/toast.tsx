"use client";

import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/cn";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { dismissToast, type ToastMessage } from "@/store/ui-slice";

const toneIcons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
} as const;

const toneIconStyles = {
  success: "text-success-600",
  error: "text-danger-600",
  info: "text-info-600",
} as const;

function ToastItem({ toast }: { toast: ToastMessage }) {
  const dispatch = useAppDispatch();
  const Icon = toneIcons[toast.tone];

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), 5200);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);

  return (
    <div
      role="status"
      className={cn(
        "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface p-3.5 text-ink shadow-pop animate-toast-in",
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", toneIconStyles[toast.tone])}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{toast.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(toast.id))}
        className="rounded-md p-1 text-muted transition-colors hover:bg-subtle hover:text-ink"
        aria-label="Dismiss notification"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const toasts = useAppSelector((state) => state.ui.toasts);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
