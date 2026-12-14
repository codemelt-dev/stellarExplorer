export function PageHead({
  title,
  about,
  action,
}: {
  title: string;
  about: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-2xl text-sm text-dim">{about}</p>
      </div>
      {action}
    </div>
  );
}
