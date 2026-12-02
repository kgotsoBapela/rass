"use client";

import { useActionState } from "react";
import { Button, FormMessage, Input, Label } from "@/components/ui";
import { inviteMember } from "./actions";

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteMember, null);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="invite_name">Full name</Label>
          <Input id="invite_name" name="full_name" autoComplete="off" required />
        </div>
        <div>
          <Label htmlFor="invite_email">Email</Label>
          <Input id="invite_email" name="email" type="email" autoComplete="off" required />
        </div>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </Button>
    </form>
  );
}
