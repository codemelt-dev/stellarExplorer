// $223.3M style compact money
export function compactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

// money held: cents up to a million, compact above, "<$0.01" for dust
export function formatUsdValue(n: number): string {
  if (n > 0 && n < 0.01) return "<$0.01";
  if (n >= 1e6) return compactUsd(n);
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function compactNumber(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}

export function formatPrice(n: number): string {
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

/** A UTC day as "2 Dec", from unix seconds. */
export function shortUtcDay(date: number): string {
  return new Date(date * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** A UTC moment as "2 Dec 00:15 UTC", from unix seconds. */
export function shortUtcTime(date: number): string {
  return `${shortUtcDay(date)} ${new Date(date * 1000).toISOString().slice(11, 16)} UTC`;
}

/**
 * The newest day both daily series have, so two figures are compared over the
 * same day. Null when they share none. Dates are unix seconds, start of the day.
 */
export function lastSharedDay(ours: Array<{ date: number }>, theirs: Array<{ date: number }>): number | null {
  const dates = new Set(theirs.map((d) => d.date));
  return ours.findLast((d) => dates.has(d.date))?.date ?? null;
}

// how far one figure is from another, as "+4.1%" or "-12.0%"
export function percentGap(ours: number, theirs: number): string {
  const gap = (ours - theirs) / theirs;
  return `${gap >= 0 ? "+" : "-"}${Math.abs(gap * 100).toFixed(1)}%`;
}
