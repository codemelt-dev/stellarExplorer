"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navGroups } from "@/lib/account/nav";
import { cn } from "@/lib/utils";

// a column beside the page on wide screens, one scrolling row above it on phones
export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Your account"
      className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:gap-4 lg:overflow-visible lg:p-3"
    >
      {navGroups.map((group) => (
        <div key={group.label} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
          <span className="hidden px-2.5 pb-1 text-xs font-medium uppercase tracking-wider text-dim lg:block">
            {group.label}
          </span>
          {group.items.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-150",
                  active
                    ? "bg-surface-2 font-medium text-foreground"
                    : "text-dim hover:bg-surface-2/60 hover:text-foreground",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-gold")} aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
