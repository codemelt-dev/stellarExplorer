import { queryContract } from "@/lib/stellar/contractSimulate";
import type { QueryOutcome, QueryValue } from "@/lib/stellar/contractQuery";

// a query form's inputs are small; anything bigger isn't one
const MAX_BODY = 32_000;

const answer = (outcome: QueryOutcome, status = 200) =>
  Response.json(outcome, { status, headers: { "Cache-Control": "private, no-store" } });

// one contract query: the form's inputs in, the decoded answer out. Through
// the server so the inputs are checked against the contract's spec and the
// RPC address stays private
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: { fn?: unknown; args?: unknown };
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) throw new Error("too large");
    body = JSON.parse(text);
  } catch {
    return answer({ status: "unavailable", message: "The query couldn't be read." }, 400);
  }
  const args = body?.args;
  if (typeof body?.fn !== "string" || args === null || typeof args !== "object" || Array.isArray(args)) {
    return answer({ status: "unavailable", message: "The query couldn't be read." }, 400);
  }
  const outcome = await queryContract(id, body.fn, args as Record<string, QueryValue>);
  return answer(outcome, outcome.status === "unavailable" ? 503 : 200);
}
