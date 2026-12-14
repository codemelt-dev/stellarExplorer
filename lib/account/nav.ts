import {
  BadgeCheck,
  Bell,
  Eye,
  Gem,
  KeyRound,
  LayoutGrid,
  NotebookPen,
  Settings,
  Tag,
  type LucideIcon,
} from "lucide-react";

export interface AccountSection {
  href: string;
  label: string;
  icon: LucideIcon;
  /** What it is for, in one line. Shown to people who aren't signed in. */
  about: string;
}

export const overview: AccountSection = {
  href: "/me",
  label: "Overview",
  icon: LayoutGrid,
  about: "Your plan and how much of it you use.",
};

export const sections = {
  watchlist: {
    href: "/me/watchlist",
    label: "Watch list",
    icon: Eye,
    about: "Follow contracts and set what should alert you: a function being called, an event, or anything at all.",
  },
  alerts: {
    href: "/me/alerts",
    label: "Alerts",
    icon: Bell,
    about: "What your rules caught, as it happens. Alerts show here in the explorer, nothing is emailed.",
  },
  tags: {
    href: "/me/tags",
    label: "Name tags",
    icon: Tag,
    about: "Give any address a name only you see. It replaces the address everywhere in the explorer.",
  },
  notes: {
    href: "/me/notes",
    label: "Transaction notes",
    icon: NotebookPen,
    about: "Keep a private note on a transaction, shown on its page when you come back.",
  },
  apiKeys: {
    href: "/me/api-keys",
    label: "API keys",
    icon: KeyRound,
    about: "Keys for reading the index from your own code, with the calls each one made.",
  },
  verified: {
    href: "/me/verified",
    label: "Verified addresses",
    icon: BadgeCheck,
    about: "Prove an address is yours by signing with it.",
  },
  plan: {
    href: "/me/plan",
    label: "Plan",
    icon: Gem,
    about: "What your plan includes.",
  },
  settings: {
    href: "/me/settings",
    label: "Settings",
    icon: Settings,
    about: "Name, email, password and how you sign in.",
  },
} satisfies Record<string, AccountSection>;

export const navGroups: Array<{ label: string; items: AccountSection[] }> = [
  { label: "Profile", items: [overview, sections.settings, sections.plan] },
  { label: "Lists", items: [sections.watchlist, sections.alerts, sections.tags, sections.notes] },
  { label: "Developer", items: [sections.apiKeys] },
  { label: "Identity", items: [sections.verified] },
];
