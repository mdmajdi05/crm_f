"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  side?: "left" | "right";
  className?: string;
  hideHeader?: boolean;
  scrollable?: boolean;
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  side = "right",
  className,
  hideHeader = false,
  scrollable = true,
}: DrawerProps) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const timer = setTimeout(() => {
      panelRef.current
        ?.querySelector<HTMLElement>("button, [href], input, select, textarea")
        ?.focus();
    }, 20);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close panel"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-[var(--ds-overlay)] backdrop-blur-[2px] animate-fade-in"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={hideHeader ? title : undefined}
        aria-labelledby={!hideHeader && title ? titleId : undefined}
        className={cn(
          "absolute inset-y-0 flex w-[min(22rem,90vw)] flex-col border-line bg-surface shadow-pop animate-slide-up",
          side === "left" ? "left-0 border-r" : "right-0 border-l",
          className,
        )}
      >
        {hideHeader ? null : (
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            {title ? (
              <h2 id={titleId} className="font-display text-xl text-ink">
                {title}
              </h2>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
        <div
          className={cn(
            "min-h-0 flex-1",
            scrollable ? "scrollbar-thin overflow-y-auto" : "overflow-hidden",
          )}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
