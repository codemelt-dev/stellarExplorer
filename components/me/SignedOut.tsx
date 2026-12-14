import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AccountSection } from "@/lib/account/nav";

// what a section's page shows to someone who isn't signed in
export function SignedOut({ section, title }: { section: AccountSection; title: string }) {
  const Icon = section.icon;
  return (
    <Card className="items-center gap-4 px-5 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface-2">
        <Icon className="size-5 text-gold" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-md text-sm text-dim">{section.about}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/sign-in">Sign in</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/sign-up">Create an account</Link>
        </Button>
      </div>
    </Card>
  );
}
