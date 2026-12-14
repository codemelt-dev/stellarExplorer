import type { Metadata } from "next";
import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Identicon } from "@/components/stellar/Identicon";
import { AccountNav } from "@/components/me/AccountNav";
import { getViewer } from "@/lib/account/account";
import type { Viewer } from "@/lib/account/types";

export const metadata: Metadata = {
  title: "Your account · Stellar Explorer",
  robots: { index: false },
};

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside className="lg:sticky lg:top-20">
        <Card className="gap-0 p-0">
          <div className="border-b border-border p-4">
            {viewer ? <SignedIn viewer={viewer} /> : <NotSignedIn />}
          </div>
          <AccountNav />
          {viewer && (
            <div className="border-t border-border p-2 lg:p-3">
              <Button variant="ghost" size="sm" className="w-full justify-start gap-2.5 px-2.5 text-dim">
                <LogOut aria-hidden="true" />
                Sign out
              </Button>
            </div>
          )}
        </Card>
      </aside>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </div>
  );
}

function SignedIn({ viewer }: { viewer: Viewer }) {
  return (
    <div className="flex items-center gap-3">
      {viewer.wallet ? (
        <Identicon address={viewer.wallet} size={36} className="shrink-0 rounded-md" />
      ) : (
        <Avatar />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold">{viewer.name}</span>
          <Badge variant="outline" className="text-dim">
            {viewer.plan === "pro" ? "Pro" : "Free"}
          </Badge>
        </span>
        {viewer.email && <span className="truncate text-xs text-dim">{viewer.email}</span>}
      </div>
    </div>
  );
}

function NotSignedIn() {
  return (
    <div className="flex items-center gap-3 lg:flex-col lg:items-stretch">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar />
        <span className="text-sm text-dim">Not signed in</span>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button asChild size="sm" className="lg:flex-1">
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="lg:flex-1">
          <Link href="/sign-up">Sign up</Link>
        </Button>
      </div>
    </div>
  );
}

function Avatar() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 text-dim">
      <UserRound className="size-4" aria-hidden="true" />
    </span>
  );
}
