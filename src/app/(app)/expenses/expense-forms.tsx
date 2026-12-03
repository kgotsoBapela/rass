"use client";

import { useActionState } from "react";
import { Button, FormMessage, Input, Label, Select } from "@/components/ui";
import { addCategory, recordExpense } from "../ledger-actions";

export function ExpenseForm({ categories, today }: { categories: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState(recordExpense, null);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="description">What was it for?</Label>
        <Input id="description" name="description" placeholder="Year-end function venue deposit" required maxLength={200} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">Amount (R)</Label>
          <Input id="amount" name="amount" inputMode="decimal" placeholder="1500" required autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="spent_on">Date</Label>
          <Input id="spent_on" name="spent_on" type="date" max={today} defaultValue={today} required />
        </div>
        <div>
          <Label htmlFor="category_id">Category</Label>
          <Select id="category_id" name="category_id" required defaultValue={categories[0]?.id ?? ""}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="paid_to">Paid to</Label>
          <Input id="paid_to" name="paid_to" placeholder="Supplier or person" maxLength={120} autoComplete="off" />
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
          <Input id="reference" name="reference" maxLength={100} autoComplete="off" />
        </div>
      </div>
      <div>
        <Label htmlFor="receipt">Receipt (optional)</Label>
        <Input id="receipt" name="receipt" type="file" accept="image/*,application/pdf" className="py-2 text-sm" />
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Record expense"}
      </Button>
    </form>
  );
}

export function CategoryForm() {
  const [state, action, pending] = useActionState(addCategory, null);
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <Input name="name" placeholder="New category" aria-label="New category" required maxLength={60} />
        <Button type="submit" variant="secondary" disabled={pending}>
          Add
        </Button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
