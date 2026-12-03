import { readCountsText } from "@/lib/stellar/indexer/readCounts";

// the request accounting for Prometheus: counts only, no addresses or visitor data
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(readCountsText(), {
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
