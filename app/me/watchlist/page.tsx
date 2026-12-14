import { Bell, BellPlus, Eye, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getWatchList } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";
import { alertSentence, type AlertRule, type WatchEntry } from "@/lib/account/types";

export default async function WatchListPage() {
  const list = await getWatchList();
  if (!list) return <SignedOut section={sections.watchlist} title="Sign in to keep a watch list" />;

  return (
    <>
      <PageHead
        title="Watch list"
        about="The contracts you follow, and what on each should alert you. Alerts show in the explorer."
        action={
          <Button>
            <Plus aria-hidden="true" />
            Watch a contract
          </Button>
        }
      />
      <Card className="gap-0 p-0">
        {list.length === 0 ? (
          <EmptyState
            icon={Eye}
            message="Nothing on your watch list yet. Add a contract here, or use Watch on any contract page."
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {list.map((entry) => (
              <Watched key={entry.address} entry={entry} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Watched({ entry }: { entry: WatchEntry }) {
  return (
    <li className="flex flex-col gap-2.5 px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {entry.label && <span className="text-sm font-semibold">{entry.label}</span>}
        <Address address={entry.address} chars={6} />
        <span className="ml-auto flex items-center gap-1">
          <span className="mr-2 text-xs text-dim">
            added <Time iso={entry.added} />
          </span>
          <Button variant="ghost" size="icon-sm" aria-label="Add an alert" title="Add an alert">
            <BellPlus aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Stop watching" title="Stop watching">
            <Trash2 aria-hidden="true" />
          </Button>
        </span>
      </div>
      {entry.alerts.length === 0 ? (
        <p className="text-sm text-dim">Watched, no alerts. It stays in your list but never alerts you.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {entry.alerts.map((rule, i) => (
            <Rule key={i} rule={rule} />
          ))}
        </ul>
      )}
    </li>
  );
}

// "Alert me when swap is called"
function Rule({ rule }: { rule: AlertRule }) {
  return (
    <li className="flex items-center gap-2 rounded-md border border-border bg-surface-2/50 px-2.5 py-1.5 text-sm">
      <Bell className="size-3.5 shrink-0 text-gold" aria-hidden="true" />
      <span>
        <span className="text-dim">Alert me when </span>
        {alertSentence(rule).map((part, i) =>
          part.data ? (
            <span key={i} className="font-mono text-contract">
              {part.text}
            </span>
          ) : (
            part.text
          ),
        )}
      </span>
    </li>
  );
}
