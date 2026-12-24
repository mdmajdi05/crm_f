"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "./button";

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Something went wrong",
  description = "The request could not be completed. Try again or come back later.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center" role="alert">
      <span className="mb-4 flex size-12 items-center justify-center rounded-full border border-danger-100 bg-danger-50 text-danger-600">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h3 className="font-display text-2xl leading-tight text-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-5"
          onClick={onRetry}
          icon={<RotateCcw className="size-3.5" aria-hidden="true" />}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}
