"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui";
import { deleteCycle } from "../actions";

export function DeleteCycle({ cycleId, cycleName, hasPayments }: { cycleId: string; cycleName: string; hasPayments: boolean }) {
  const [state, action, pending] = useActionState(deleteCycle, null);

  if (hasPayments) {
    return (
      <p className="text-sm text-slate-600">
        This cycle has payments recorded, so it can&apos;t be deleted. Payments are never removed from the ledger.
      </p>
    );
  }

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete “${cycleName}” with its milestones and member targets? This can't be undone.`)) {
          e.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={cycleId} />
      <p className="text-sm text-slate-600">
        Removes the cycle, its milestones and its member targets. Only possible while no payments are recorded.
      </p>
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete cycle"}
      </button>
    </form>
  );
}
