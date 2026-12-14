import type { Metadata } from "next";
import { AuthForm } from "@/components/me/AuthForm";

export const metadata: Metadata = { title: "Sign in · Stellar Explorer", robots: { index: false } };

export default function SignInPage() {
  return <AuthForm mode="sign-in" />;
}
