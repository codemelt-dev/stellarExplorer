import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { Time, TimeExact } from "@/components/stellar/Time";
import { PageHead } from "@/components/me/PageHead";
import { QuotaTile } from "@/components/me/QuotaTile";
import { CardHead, Row, Rows } from "@/components/me/Rows";
import { getUsage, getViewer } from "@/lib/account/account";
import { sections, type AccountSection } from "@/lib/account/nav";
import type { QuotaKey } from "@/lib/account/types";

const TILES: Array<{ key: QuotaKey; section: AccountSection; label?: string; unit: string }> = [
  { key: "watched", section: sections.watchlist, label: "Watched contracts", unit: "contracts" },
  { key: "alerts", section: sections.alerts, label: "Alert rules", unit: "rules" },
  { key: "tags", section: sections.tags, unit: "tags" },
  { key: "notes", section: sections.notes, unit: "notes" },
  { key: "apiKeys", section: sections.apiKeys, unit: "keys" },
  { key: "verified", section: sections.verified, unit: "addresses" },
];

export default async function OverviewPage() {
  const [viewer, usage] = await Promise.all([getViewer(), getUsage()]);
  return (
    <>
      {viewer ? (
        <PageHead title="Overview" about="Your plan, what you keep here and how much of it you use." />
      ) : (
        <PageHead
          title="Your own layer on the explorer"
          about="An account keeps your watch list, alerts, private names and notes, and your API keys. The explorer itself stays open to everyone, no account needed."
          action={
            <Button asChild>
              <Link href="/sign-up">Create an account</Link>
            </Button>
          }
        />
      )}

      {viewer && (
        <Card className="flex-row flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-2">
            <sections.plan.icon className="size-5 text-gold" aria-hidden="true" />
          </span>
          <div className="flex min-w-48 flex-1 flex-col">
            <span className="text-base font-semibold">{viewer.plan === "pro" ? "Pro plan" : "Free plan"}</span>
            <span className="text-sm text-dim">
              {viewer.plan === "pro"
                ? "Higher limits and CSV exports are on."
                : "Pro raises the limits below and adds CSV exports."}
            </span>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={sections.plan.href}>{viewer.plan === "pro" ? "Manage plan" : "See plans"}</Link>
          </Button>
        </Card>
      )}

      <section aria-label={usage ? "Usage" : "What an account keeps"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TILES.map((t) => (
          <QuotaTile key={t.key} section={t.section} label={t.label} quota={usage?.[t.key] ?? null} unit={t.unit} />
        ))}
      </section>

      {viewer && (
        <Card className="gap-0 p-0">
          <CardHead title="Your details" />
          <Rows>
            <Row label="Name">{viewer.name}</Row>
            <Row label="Email">{viewer.email ?? <span className="font-normal text-dim">No email on this account</span>}</Row>
            <Row label="Wallet">
              {viewer.wallet ? (
                <Address address={viewer.wallet} chars={6} />
              ) : (
                <span className="font-normal text-dim">No wallet linked</span>
              )}
            </Row>
            <Row label="Member since">
              <Time iso={viewer.joined} />
            </Row>
            <Row
              label="Last sign-in"
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href={sections.settings.href}>Settings</Link>
                </Button>
              }
            >
              <TimeExact iso={viewer.lastSignIn} />
            </Row>
          </Rows>
        </Card>
      )}
    </>
  );
}
