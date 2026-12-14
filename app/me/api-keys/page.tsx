import { KeyRound, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getApiKeys } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";

export default async function ApiKeysPage() {
  const keys = await getApiKeys();
  if (!keys) return <SignedOut section={sections.apiKeys} title="Sign in to create API keys" />;

  return (
    <>
      <PageHead
        title="API keys"
        about="Keys for reading the index from your own code. A key is shown in full once, when you create it."
        action={
          <Button>
            <Plus aria-hidden="true" />
            Create a key
          </Button>
        }
      />
      <Card className="gap-0 p-0">
        {keys.length === 0 ? (
          <EmptyState icon={KeyRound} message="No keys yet. Create one to start calling the API." />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="flex min-w-40 flex-1 flex-col gap-1">
                  <span className="text-sm font-semibold">{k.name}</span>
                  <span className="font-mono text-xs text-dim">{k.prefix}…</span>
                </div>
                <Fact label="Calls today">{k.callsToday.toLocaleString("en-US")}</Fact>
                <Fact label="Last used">{k.lastUsed ? <Time iso={k.lastUsed} /> : "Never"}</Fact>
                <Fact label="Created">
                  <Time iso={k.created} />
                </Fact>
                <Button variant="destructive" size="sm">
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-20 flex-col gap-0.5">
      <span className="text-xs text-dim">{label}</span>
      <span className="text-sm tabular-nums">{children}</span>
    </div>
  );
}
