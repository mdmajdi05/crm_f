import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/brand";

export default function NotFound() {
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
          <span className="flex size-12 items-center justify-center rounded-full border border-line bg-subtle text-muted">
            <FileQuestion className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-5 font-mono text-xs font-semibold tracking-[0.2em] text-muted">404</p>
          <h1 className="mt-2 font-display text-4xl leading-tight text-ink">Page not found</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            The page you followed does not exist, or it moved into one of the module workspaces.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/">
              <Button>Back to modules</Button>
            </Link>
            <Link href="/workspace">
              <Button variant="outline">Open workspace</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
