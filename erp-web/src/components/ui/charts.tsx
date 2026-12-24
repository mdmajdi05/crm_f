import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { DashboardPoint, DashboardSlice } from "@/types/api";

export function ChartCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("rounded-xl border border-line bg-surface p-5 shadow-card sm:p-6", className)}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl leading-tight text-ink">{title}</h2>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const SERIES = [
  { key: "leads" as const, label: "Leads", color: "var(--chart-1)" },
  { key: "enquiries" as const, label: "Enquiries", color: "var(--chart-2)" },
];

export function LineChart({ data }: { data: DashboardPoint[] }) {
  const width = 720;
  const height = 250;
  const padding = { top: 24, right: 20, bottom: 30, left: 34 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(4, ...data.flatMap((point) => [point.leads, point.enquiries]));
  const niceMax = Math.ceil(maxValue / 4) * 4;
  const x = (index: number) =>
    padding.left + (data.length <= 1 ? 0 : (index / (data.length - 1)) * innerWidth);
  const y = (value: number) => padding.top + innerHeight - (value / niceMax) * innerHeight;
  const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        {SERIES.map((series) => (
          <span key={series.key} className="inline-flex items-center gap-1.5">
            <span
              className="size-2 shrink-0"
              style={{ backgroundColor: series.color }}
              aria-hidden="true"
            />
            {series.label}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Leads and enquiries per day"
      >
        {[0, 1, 2, 3, 4].map((tick) => {
          const value = (niceMax / 4) * tick;
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y(value)}
                y2={y(value)}
                stroke="var(--chart-grid)"
                strokeWidth={1}
              />
              <text
                x={padding.left - 8}
                y={y(value) + 3.5}
                textAnchor="end"
                fill="var(--ds-muted)"
                fontSize="10"
              >
                {value}
              </text>
            </g>
          );
        })}
        {SERIES.map((series) => {
          const points = data
            .map((point, index) => `${x(index)},${y(point[series.key])}`)
            .join(" ");
          return (
            <g key={series.key}>
              <polyline
                points={points}
                fill="none"
                stroke={series.color}
                strokeWidth={2}
                strokeLinejoin="miter"
              />
              {data.map((point, index) => (
                <rect
                  key={`${series.key}-${point.date}`}
                  x={x(index) - 2.5}
                  y={y(point[series.key]) - 2.5}
                  width={5}
                  height={5}
                  fill={series.color}
                >
                  <title>{`${dayLabel.format(new Date(point.date))}: ${point[series.key]} ${series.label.toLowerCase()}`}</title>
                </rect>
              ))}
            </g>
          );
        })}
        {data.map((point, index) =>
          index % 2 === 0 ? (
            <text
              key={`label-${point.date}`}
              x={x(index)}
              y={height - 8}
              textAnchor="middle"
              fill="var(--ds-muted)"
              fontSize="10"
            >
              {dayLabel.format(new Date(point.date))}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

export function BarList({
  data,
  emptyLabel = "No data",
}: {
  data: DashboardSlice[];
  emptyLabel?: string;
}) {
  const max = Math.max(1, ...data.map((item) => item.count));
  if (data.length === 0)
    return <p className="py-10 text-center text-sm text-muted">{emptyLabel}</p>;
  return (
    <ul className="space-y-4">
      {data.map((item) => (
        <li key={item.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate font-medium text-ink">{item.label}</span>
            <span className="font-mono text-[11px] text-muted">{item.count}</span>
          </div>
          <div className="h-2 bg-[var(--chart-track)]">
            <div
              className="h-full bg-[var(--chart-1)]"
              style={{ width: `${Math.max(2, (item.count / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

const DONUT_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export function DonutChart({ data, centerLabel }: { data: DashboardSlice[]; centerLabel: string }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-center">
      <div className="relative shrink-0">
        <svg viewBox="0 0 160 160" className="size-44" role="img" aria-label={centerLabel}>
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--chart-track)"
            strokeWidth="14"
          />
          {total > 0
            ? data.map((item, index) => {
                const fraction = item.count / total;
                const dash = fraction * circumference;
                const circle = (
                  <circle
                    key={item.key}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={DONUT_COLORS[index % DONUT_COLORS.length]}
                    strokeWidth="14"
                    strokeLinecap="butt"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={-offset}
                    transform="rotate(-90 80 80)"
                  >
                    <title>{`${item.label}: ${item.count}`}</title>
                  </circle>
                );
                offset += dash;
                return circle;
              })
            : null}
          <text
            x="80"
            y="79"
            textAnchor="middle"
            fill="var(--ds-ink)"
            fontSize="28"
            fontWeight={600}
            fontFamily="var(--ds-font-display)"
          >
            {total}
          </text>
          <text x="80" y="97" textAnchor="middle" fill="var(--ds-muted)" fontSize="10">
            {centerLabel}
          </text>
        </svg>
      </div>
      <ul className="grid w-full grid-cols-1 gap-2.5 text-xs sm:w-auto sm:min-w-36">
        {data.map((item, index) => (
          <li key={item.key} className="flex items-center justify-between gap-6">
            <span className="inline-flex items-center gap-2 text-muted">
              <span
                className="size-2.5 shrink-0"
                style={{ backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }}
                aria-hidden="true"
              />
              {item.label}
            </span>
            <span className="font-mono font-medium text-ink">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
