"use client";

import { useActionState, useState } from "react";
import { reverseEntry } from "@/app/(app)/ledger-actions";
import { Button, FormMessage, Input } from "@/components/ui";

/** Admin-only control to reverse a ledger entry, asking for a reason. */
export function ReverseButton({ kind, id }: { kind: "contribution" | "expense" | "refund"; id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(reverseEntry, null);

  if (state?.ok) return <span className="text-xs text-slate-500">Reversed</span>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-red-700 hover:underline">
        Reverse
      </button>
    );

  return (
    <form action={action} className="mt-2 w-full space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <Input name="reason" placeholder="Reason, e.g. captured twice" required maxLength={200} />
      <FormMessage state={state} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="bg-red-700 px-3 py-1.5 hover:bg-red-800">
          {pending ? "Reversing…" : "Confirm reversal"}
        </Button>
        <Button type="button" variant="secondary" className="px-3 py-1.5" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
