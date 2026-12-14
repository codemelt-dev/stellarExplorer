import { BadgeCheck, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getVerifiedAddresses } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";

export default async function VerifiedPage() {
  const verified = await getVerifiedAddresses();
  if (!verified) return <SignedOut section={sections.verified} title="Sign in to verify an address" />;

  return (
    <>
      <PageHead
        title="Verified addresses"
        about="Addresses you proved are yours by signing a message with them. Signing moves nothing and costs nothing."
        action={
          <Button>
            <Plus aria-hidden="true" />
            Verify an address
          </Button>
        }
      />
      <Card className="gap-0 p-0">
        {verified.length === 0 ? (
          <EmptyState
            icon={BadgeCheck}
            message="No verified addresses yet. Connect the wallet that holds the address and sign the message we show you."
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {verified.map((v) => (
              <li key={v.address} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5">
                <Address address={v.address} chars={6} />
                <span className="flex items-center gap-1 text-xs text-ok">
                  <BadgeCheck className="size-3.5" aria-hidden="true" />
                  Verified
                </span>
                <span className="ml-auto flex items-center gap-1">
                  <span className="mr-2 text-xs text-dim">
                    <Time iso={v.verified} />
                  </span>
                  <Button variant="ghost" size="icon-sm" aria-label="Remove this address" title="Remove">
                    <Trash2 aria-hidden="true" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
