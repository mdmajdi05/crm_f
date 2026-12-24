import { ChevronRight, Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { TableSkeleton } from "./skeleton";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  emptyIcon?: LucideIcon;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  footer?: ReactNode;
  caption?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  loading = false,
  error,
  onRetry,
  onRowClick,
  rowClassName,
  emptyIcon = Inbox,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  emptyAction,
  footer,
  caption,
}: DataTableProps<T>) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
      {loading ? (
        <TableSkeleton rows={5} columns={Math.min(columns.length, 6)} />
      ) : error ? (
        <ErrorState title="Could not load this list" description={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            {caption ? <caption className="sr-only">{caption}</caption> : null}
            <thead className="border-b border-line bg-subtle/55">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(
                      "whitespace-nowrap px-4 py-3 text-xs font-semibold text-muted",
                      column.headerClassName,
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    "transition-colors duration-150",
                    onRowClick &&
                      "group cursor-pointer hover:bg-subtle/60 focus-visible:bg-subtle/60 focus-visible:outline-none",
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((column, index) => (
                    <td
                      key={column.key}
                      className={cn("px-4 py-3.5 align-middle", column.className)}
                    >
                      {index === columns.length - 1 && onRowClick ? (
                        <span className="flex items-center gap-2">
                          <span className="min-w-0 flex-1">{column.cell(row)}</span>
                          <ChevronRight
                            className="size-3.5 shrink-0 text-muted/50 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--ds-accent)]"
                            aria-hidden="true"
                          />
                        </span>
                      ) : (
                        column.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {footer}
    </div>
  );
}
