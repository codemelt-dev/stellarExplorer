import { cn } from "@/lib/utils";

// a card of label / value / action lines
export function Rows({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("flex flex-col divide-y divide-border", className)}>{children}</dl>;
}

export function Row({
  label,
  children,
  action,
}: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
      <dt className="w-full text-sm text-dim sm:w-44 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm font-medium break-words">{children}</dd>
      {action}
    </div>
  );
}

/** A card's title bar. */
export function CardHead({ title, about }: { title: string; about?: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {about && <p className="text-sm text-dim">{about}</p>}
    </div>
  );
}
