import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getNameTags } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";

export default async function TagsPage() {
  const tags = await getNameTags();
  if (!tags) return <SignedOut section={sections.tags} title="Sign in to name addresses" />;

  return (
    <>
      <PageHead
        title="Name tags"
        about="Names only you see. A tagged address shows under its name everywhere in the explorer."
        action={
          <Button>
            <Plus aria-hidden="true" />
            Tag an address
          </Button>
        }
      />
      <Card className="gap-0 p-0">
        {tags.length === 0 ? (
          <EmptyState icon={Tag} message="No name tags yet. Tag an address to see your own name for it instead of the key." />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {tags.map((t) => (
              <li key={t.address} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-sm font-semibold">{t.tag}</span>
                    <Address address={t.address} chars={6} />
                  </span>
                  {t.note && <span className="text-sm text-dim">{t.note}</span>}
                </div>
                <span className="flex items-center gap-1">
                  <span className="mr-2 text-xs text-dim">
                    <Time iso={t.added} />
                  </span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.tag}`} title="Edit">
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${t.tag}`} title="Remove">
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
