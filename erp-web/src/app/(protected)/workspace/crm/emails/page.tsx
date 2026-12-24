import { Suspense } from "react";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmailsView } from "@/features/crm/emails-view";

export default function EmailsPage() {
  return (
    <Suspense
      fallback={
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
          <TableSkeleton rows={6} columns={6} />
        </div>
      }
    >
      <EmailsView />
    </Suspense>
  );
}
