import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { APP_NAME } from "@/lib/brand";

export default function ForbiddenPage() {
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
        <AccessDenied />
      </main>
    </div>
  );
}
