"use client";

import { useActionState } from "react";
import { Button, FormMessage, Input, Label, Select } from "@/components/ui";
import { recordContribution } from "../ledger-actions";

type Option = { id: string; name: string };

export function ContributionForm({
  members,
  cycles,
  defaultCycleId,
  today,
}: {
  members: Option[];
  cycles: Option[];
  defaultCycleId: string;
  today: string;
}) {
  const [state, action, pending] = useActionState(recordContribution, null);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="member_id">Member</Label>
          <Select id="member_id" name="member_id" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="cycle_id">Cycle</Label>
          <Select id="cycle_id" name="cycle_id" required defaultValue={defaultCycleId}>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="amount">Amount (R)</Label>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="500" required autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="paid_on">Date paid</Label>
          <Input id="paid_on" name="paid_on" type="date" max={today} defaultValue={today} required />
        </div>
        <div>
          <Label htmlFor="method">Method</Label>
          <Select id="method" name="method" defaultValue="eft">
            <option value="eft">EFT</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="other">Other</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="reference">Reference</Label>
          <Input id="reference" name="reference" placeholder="Bank reference" maxLength={100} autoComplete="off" />
        </div>
      </div>
      <div>
        <Label htmlFor="note">Note</Label>
        <Input id="note" name="note" maxLength={300} autoComplete="off" />
      </div>
      <div>
        <Label htmlFor="proof">Proof of payment (optional)</Label>
        <Input id="proof" name="proof" type="file" accept="image/*,application/pdf" className="py-2 text-sm" />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Record payment"}
      </Button>
    </form>
  );
}
