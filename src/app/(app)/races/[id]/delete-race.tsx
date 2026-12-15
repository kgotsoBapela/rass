"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui";
import { deleteRace } from "../actions";

export function DeleteRace({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(deleteRace, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete “${name}”, its pictures and who rode it? This can't be undone.`)) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-xl border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete race"}
      </button>
    </form>
  );
}
