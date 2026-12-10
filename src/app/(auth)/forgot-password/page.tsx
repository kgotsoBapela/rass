"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthShell, Button, FormMessage, Input, Label } from "@/components/ui";
import { requestPasswordReset } from "../actions";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to choose a new password.">
      <form action={action} className="space-y-4">
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-medium text-peloton-800 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
