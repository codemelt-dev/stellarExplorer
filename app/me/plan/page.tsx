import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHead } from "@/components/me/PageHead";
import { SignedOut } from "@/components/me/SignedOut";
import { getViewer } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";
import type { Plan } from "@/lib/account/types";
import { cn } from "@/lib/utils";

const PLANS: Array<{ id: Plan; name: string; about: string; includes: string[] }> = [
  {
    id: "free",
    name: "Free",
    about: "Everything the explorer shows, plus your own lists.",
    includes: ["Watch list with alerts", "Private name tags and transaction notes", "API keys with the free call limit"],
  },
  {
    id: "pro",
    name: "Pro",
    about: "For teams and heavy use.",
    includes: ["Everything in Free", "Higher limits on watched addresses, alerts and API calls", "CSV exports"],
  },
];

export default async function PlanPage() {
  const viewer = await getViewer();
  if (!viewer) return <SignedOut section={sections.plan} title="Sign in to see your plan" />;

  return (
    <>
      <PageHead title="Plan" about="What your plan includes, and what the other one adds." />
      <div className="grid gap-4 md:grid-cols-2">
        {PLANS.map((plan) => {
          const current = plan.id === viewer.plan;
          return (
            <Card key={plan.id} className={cn("gap-4 p-5", current && "ring-gold/60")}>
              <div className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{plan.name}</h2>
                  {current && <Badge variant="outline">Your plan</Badge>}
                </span>
                <p className="text-sm text-dim">{plan.about}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-2">
                {plan.includes.map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm">
                    <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
                    {line}
                  </li>
                ))}
              </ul>
              {!current && (
                <Button className="self-start">{plan.id === "pro" ? "Upgrade to Pro" : "Switch to Free"}</Button>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
