"use client";

import { useActionState, useState } from "react";
import { Button, FormMessage, Input } from "@/components/ui";
import { formatRand, parseRandToCents } from "@/lib/money";
import { saveTargets } from "../actions";

type Row = { id: string; name: string; status: string; targetCents: number | null; paidCents: number };

function toInput(cents: number | null) {
  if (cents === null) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function TargetsForm({ cycleId, rows }: { cycleId: string; rows: Row[] }) {
  const [state, action, pending] = useActionState(saveTargets, null);
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(rows.map((r) => [r.id, toInput(r.targetCents)])),
  );
  const total = Object.values(values).reduce((sum, v) => {
    const c = v.trim() === "0" ? 0 : parseRandToCents(v);
    return sum + (c ?? 0);
  }, 0);

  if (rows.length === 0) return <p className="text-sm text-slate-600">Invite members first.</p>;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="cycle_id" value={cycleId} />
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <label htmlFor={`t_${r.id}`} className="block truncate text-sm font-medium">
                {r.name}
                {r.status === "paused" && <span className="ml-2 text-xs font-normal text-amber-700">paused</span>}
              </label>
              <p className="text-xs text-slate-500">Paid so far {formatRand(r.paidCents)}</p>
            </div>
            <div className="flex w-36 shrink-0 items-center gap-1">
              <span className="text-sm text-slate-500">R</span>
              <Input
                id={`t_${r.id}`}
                name={`target_${r.id}`}
                inputMode="decimal"
                placeholder="—"
                value={values[r.id]}
                onChange={(e) => setValues((v) => ({ ...v, [r.id]: e.target.value }))}
                className="text-right"
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-sm">
        <span className="font-medium text-slate-700">Group target</span>
        <span className="font-semibold">{formatRand(total)}</span>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save targets"}
      </Button>
    </form>
  );
}
