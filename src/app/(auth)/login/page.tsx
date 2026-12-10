import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/ui";
import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { LinkError } from "./link-error";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthShell title="Sign in" subtitle="Members only. Your admin sends you an invite to get started.">
      <Suspense>
        <LinkError />
      </Suspense>
      <LoginForm />
      <p className="mt-4 text-center text-sm">
        <Link href="/forgot-password" className="font-medium text-peloton-800 hover:underline">
          Forgot your password?
        </Link>
      </p>
    </AuthShell>
  );
}
