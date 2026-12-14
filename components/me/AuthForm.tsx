"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const MIN_PASSWORD = 8;

const COPY = {
  "sign-in": {
    title: "Sign in",
    about: "To your watch list, alerts, name tags and API keys.",
    submit: "Sign in",
    other: { text: "New here?", link: "Create an account", href: "/sign-up" },
  },
  "sign-up": {
    title: "Create an account",
    about: "Free. The explorer itself never needs one.",
    submit: "Create account",
    other: { text: "Already have one?", link: "Sign in", href: "/sign-in" },
  },
} as const;

type Problem = { field: "email" | "password" | "form"; message: string };

export function AuthForm({ mode }: { mode: keyof typeof COPY }) {
  const copy = COPY[mode];
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      return setProblem({ field: "email", message: "Enter an email address, like name@example.com." });
    }
    if (mode === "sign-up" && password.length < MIN_PASSWORD) {
      return setProblem({ field: "password", message: `Use at least ${MIN_PASSWORD} characters.` });
    }
    if (!password) return setProblem({ field: "password", message: "Enter your password." });
    notOpen();
  }

  // nothing signs anyone in yet
  function notOpen() {
    setProblem({ field: "form", message: "Accounts aren't open yet. Nothing was sent." });
  }

  const wrong = (field: Problem["field"]) => (problem?.field === field ? problem.message : null);

  return (
    <Card className="mx-auto mt-6 w-full max-w-sm gap-5 p-6 sm:mt-12">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{copy.title}</h1>
        <p className="text-sm text-dim">{copy.about}</p>
      </div>

      <Button type="button" variant="outline" className="h-10 gap-2" onClick={notOpen}>
        <Wallet aria-hidden="true" />
        Continue with a wallet
      </Button>

      <div className="flex items-center gap-3 text-xs text-dim" role="separator">
        <span className="h-px flex-1 bg-border" />
        or with email
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field id={`${id}-email`} label="Email" error={wrong("email")}>
          <Input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={wrong("email") ? true : undefined}
            aria-describedby={wrong("email") ? `${id}-email-error` : undefined}
            className="h-10"
          />
        </Field>
        <Field
          id={`${id}-password`}
          label="Password"
          hint={mode === "sign-up" ? `At least ${MIN_PASSWORD} characters.` : undefined}
          error={wrong("password")}
        >
          <Input
            id={`${id}-password`}
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={wrong("password") ? true : undefined}
            aria-describedby={wrong("password") ? `${id}-password-error` : undefined}
            className="h-10"
          />
        </Field>
        <Button type="submit" className="h-10">
          {copy.submit}
        </Button>
        {wrong("form") && (
          <p role="alert" className="text-sm text-dim">
            {wrong("form")}
          </p>
        )}
      </form>

      <p className="text-sm text-dim">
        {copy.other.text}{" "}
        <Link href={copy.other.href} className="rounded-sm text-gold underline-offset-4 hover:underline">
          {copy.other.link}
        </Link>
      </p>
    </Card>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-fail">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-dim">{hint}</p>
      )}
    </div>
  );
}
