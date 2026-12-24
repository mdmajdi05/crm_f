import { ArrowLeft, ShieldX } from "lucide-react";
import Link from "next/link";
import { Button } from "./button";

export interface AccessDeniedProps {
  title?: string;
  description?: string;
}

export function AccessDenied({
  title = "Access denied",
  description = "Your role does not include this area. Ask an administrator to review your access.",
}: AccessDeniedProps) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full border border-danger-100 bg-danger-50 text-danger-600">
        <ShieldX className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-5 font-mono text-xs font-semibold tracking-[0.2em] text-muted">403</p>
      <h1 className="mt-2 font-display text-3xl leading-tight text-ink">{title}</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/">
          <Button variant="primary" icon={<ArrowLeft className="size-4" aria-hidden="true" />}>
            Back to modules
          </Button>
        </Link>
        <Link href="/profile">
          <Button variant="outline">Open profile</Button>
        </Link>
      </div>
    </div>
  );
}
