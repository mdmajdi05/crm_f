"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas px-4 py-6 sm:px-8">
      <Link href="/" className="flex items-center gap-2.5 self-start">
        <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar font-display text-base font-semibold leading-none text-sidebar-ink">
          {APP_NAME.slice(0, 1)}
        </span>
        <span className="font-display text-base font-semibold leading-tight text-ink">
          {APP_NAME}
        </span>
      </Link>

      <main id="main" className="flex flex-1 items-center justify-center py-12">
        <div className="w-full max-w-md">
          <span className="flex size-12 items-center justify-center rounded-full border border-danger-100 bg-danger-50 text-danger-600">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-4xl leading-tight text-ink">
            Something went wrong
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            This screen could not be rendered. Try again, or return to the module launcher and
            reopen the workspace.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={reset} icon={<RotateCcw className="size-4" aria-hidden="true" />}>
              Try again
            </Button>
            <Link href="/">
              <Button variant="outline">Back to modules</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
