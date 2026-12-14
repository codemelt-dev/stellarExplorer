import type { Metadata } from "next";
import { AuthForm } from "@/components/me/AuthForm";

export const metadata: Metadata = { title: "Create an account · Stellar Explorer", robots: { index: false } };

export default function SignUpPage() {
  return <AuthForm mode="sign-up" />;
}
