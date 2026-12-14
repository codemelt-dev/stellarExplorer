import Link from "next/link";
import { NotebookPen, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Time } from "@/components/stellar/Time";
import { EmptyState } from "@/components/states/EmptyState";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getTxNotes } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";

export default async function NotesPage() {
  const notes = await getTxNotes();
  if (!notes) return <SignedOut section={sections.notes} title="Sign in to keep notes on transactions" />;

  return (
    <>
      <PageHead
        title="Transaction notes"
        about="Private notes on transactions. Each one also shows on its transaction's page, to you only."
      />
      <Card className="gap-0 p-0">
        {notes.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            message="No notes yet. Open a transaction and use Add note to remember what it was for."
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {notes.map((n) => (
              <li key={n.hash} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3.5">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm">{n.note}</span>
                  <Link
                    href={`/tx/${n.hash}`}
                    title={n.hash}
                    className="w-fit rounded-sm font-mono text-xs text-gold underline-offset-4 hover:underline"
                  >
                    {n.hash.slice(0, 8)}…{n.hash.slice(-8)}
                  </Link>
                </div>
                <span className="flex items-center gap-1">
                  <span className="mr-2 text-xs text-dim">
                    <Time iso={n.added} />
                  </span>
                  <Button variant="ghost" size="icon-sm" aria-label="Edit note" title="Edit">
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete note" title="Delete">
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
