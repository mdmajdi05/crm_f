"use client";

import { FileText, UploadCloud, X } from "lucide-react";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";

export interface FileUploadProps {
  label: string;
  hint?: string;
  accept?: string;
  maxSize?: number;
  value?: string;
  onSelect: (file: File | null) => void;
  className?: string;
}

export function FileUpload({
  label,
  hint,
  accept,
  maxSize = 2 * 1024 * 1024,
  value,
  onSelect,
  className,
}: FileUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | undefined>(value);
  const [error, setError] = useState<string | undefined>();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setFileName(undefined);
      onSelect(null);
      return;
    }
    if (file.size > maxSize) {
      setError(`File is larger than ${formatBytes(maxSize)}.`);
      event.target.value = "";
      return;
    }
    setError(undefined);
    setFileName(file.name);
    onSelect(file);
  }

  function clear() {
    setFileName(undefined);
    setError(undefined);
    onSelect(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className={cn("w-full", className)}>
      <label htmlFor={inputId} className="mb-1.5 block text-xs font-semibold text-ink">
        {label}
      </label>
      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-3 transition-colors",
          error
            ? "border-danger-600 bg-danger-50/40"
            : "border-line-strong bg-subtle/40 hover:border-[var(--ds-accent)]",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          {fileName ? (
            <FileText className="size-4 shrink-0 text-[var(--ds-accent)]" aria-hidden="true" />
          ) : (
            <UploadCloud className="size-4 shrink-0 text-muted" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">
              {fileName ?? "No file selected"}
            </p>
            <p className="text-xs text-muted">{hint ?? `Max ${formatBytes(maxSize)}`}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {fileName ? (
            <button
              type="button"
              onClick={clear}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
              aria-label={`Remove ${fileName}`}
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-ink/35 hover:bg-subtle"
          >
            Browse
          </button>
        </div>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={handleChange}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
