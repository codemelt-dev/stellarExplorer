import Link from "next/link";
import type { AccountSection } from "@/lib/account/nav";
import type { Quota } from "@/lib/account/types";
import { cn } from "@/lib/utils";

// one of the things an account keeps: how many, out of how many, and the way in.
// Without a quota (signed out) it says what the thing is for instead
export function QuotaTile({
  section,
  label = section.label,
  quota,
  unit,
}: {
  section: AccountSection;
  label?: string;
  quota: Quota | null;
  /** What is counted, after the limit: "50 addresses". */
  unit: string;
}) {
  const Icon = section.icon;
  const share = quota?.limit ? Math.min(1, quota.used / quota.limit) : null;
  return (
    <Link
      href={section.href}
      className="tile flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-xs text-dim">{label}</span>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-dim">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </span>
      {quota ? (
        <>
          <span className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-2xl font-semibold tracking-tight">{quota.used.toLocaleString("en-US")}</span>
            <span className="truncate text-xs text-dim">
              {quota.limit === null ? `${unit}, no limit` : `of ${quota.limit.toLocaleString("en-US")} ${unit}`}
            </span>
          </span>
          <span
            className="h-1 overflow-hidden rounded-full bg-surface-2"
            role={share === null ? undefined : "meter"}
            aria-label={share === null ? undefined : `${label} used`}
            aria-valuemin={share === null ? undefined : 0}
            aria-valuemax={share === null ? undefined : quota.limit ?? undefined}
            aria-valuenow={share === null ? undefined : quota.used}
          >
            {share !== null && (
              <span
                className={cn("block h-full rounded-full", share >= 0.9 ? "bg-fail" : "bg-gold")}
                // a sliver even at 1 of 10,000, so the bar never reads as empty
                style={{ width: quota.used ? `max(${share * 100}%, 4px)` : 0 }}
              />
            )}
          </span>
        </>
      ) : (
        <span className="text-sm text-pretty text-dim">{section.about}</span>
      )}
    </Link>
  );
}
