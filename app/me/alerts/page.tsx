import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getAlerts } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";
import { alertHappened, type Alert } from "@/lib/account/types";
import { cn } from "@/lib/utils";

export default async function AlertsPage() {
  const alerts = await getAlerts();
  if (!alerts) return <SignedOut section={sections.alerts} title="Sign in to get alerts" />;
  const unread = alerts.filter((a) => !a.read).length;

  return (
    <>
      <PageHead
        title="Alerts"
        about={
          <>
            What your rules caught, newest first.{" "}
            <Link href={sections.watchlist.href} className="rounded-sm text-gold underline-offset-4 hover:underline">
              Set rules on your watch list
            </Link>
            .
          </>
        }
        action={
          unread > 0 && (
            <Button variant="outline">
              <CheckCheck aria-hidden="true" />
              Mark {unread} as read
            </Button>
          )
        }
      />
      <Card className="gap-0 p-0">
        {alerts.length === 0 ? (
          <EmptyState icon={Bell} message="No alerts yet. They show up here the moment one of your rules matches." />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {alerts.map((alert) => (
              <Caught key={alert.id} alert={alert} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

// "[contract] got a call to swap", with the transaction it happened in
function Caught({ alert }: { alert: Alert }) {
  return (
    <li className="flex items-start gap-3 px-5 py-3.5">
      <span
        className={cn("mt-2 size-2 shrink-0 rounded-full", alert.read ? "bg-transparent" : "bg-gold")}
        role={alert.read ? undefined : "img"}
        aria-label={alert.read ? undefined : "Unread"}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm", alert.read && "text-dim")}>
          <Address address={alert.contract} chars={6} copy={false} />
          <span>
            {alertHappened(alert.rule).map((part, i) =>
              part.data ? (
                <span key={i} className="font-mono text-contract">
                  {part.text}
                </span>
              ) : (
                part.text
              ),
            )}
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-dim">
          <Link
            href={`/tx/${alert.txHash}`}
            title={alert.txHash}
            className="rounded-sm font-mono text-gold underline-offset-4 hover:underline"
          >
            {alert.txHash.slice(0, 8)}…{alert.txHash.slice(-8)}
          </Link>
          <span>ledger {alert.ledger.toLocaleString("en-US")}</span>
        </p>
      </div>
      <span className="shrink-0 pt-0.5 text-xs text-dim">
        <Time iso={alert.at} />
      </span>
    </li>
  );
}
