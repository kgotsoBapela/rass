"use client";

import { useActionState } from "react";
import { Button, FormMessage, Input, Label, Select } from "@/components/ui";
import { recordRefund } from "../../ledger-actions";

export function RefundForm({ memberId, calculatedCents, today }: { memberId: string; calculatedCents: number; today: string }) {
  const [state, action, pending] = useActionState(recordRefund, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="member_id" value={memberId} />
      <input type="hidden" name="calculated_cents" value={calculatedCents} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="r_amount">Refund amount (R)</Label>
          <Input
            id="r_amount"
            name="amount"
            inputMode="decimal"
            defaultValue={(calculatedCents / 100).toFixed(2)}
            required
            autoComplete="off"
          />
        </div>
        <div>
          <Label htmlFor="r_paid_on">Date paid</Label>
          <Input id="r_paid_on" name="paid_on" type="date" defaultValue={today} required />
        </div>
        <div>
          <Label htmlFor="r_method">Method</Label>
          <Select id="r_method" name="method" defaultValue="eft">
            <option value="eft">EFT</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="r_reference">Reference</Label>
          <Input id="r_reference" name="reference" maxLength={100} autoComplete="off" />
        </div>
      </div>
      <div>
        <Label htmlFor="r_note">Note (required if the amount differs from the calculation)</Label>
        <Input id="r_note" name="note" maxLength={300} autoComplete="off" />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Record refund"}
      </Button>
    </form>
  );
}
