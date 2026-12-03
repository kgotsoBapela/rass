"use client";

import { useActionState } from "react";
import { Button, FormMessage, Input, Label, type FormState } from "@/components/ui";
import type { CycleWithMilestones } from "@/lib/data";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const DEFAULT_PCT = [50, 75, 100];

export function CycleForm({ action, cycle, submitLabel }: { action: Action; cycle?: CycleWithMilestones; submitLabel: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-4">
      {cycle && <input type="hidden" name="id" value={cycle.id} />}
      <div>
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" placeholder="2027 savings" defaultValue={cycle?.name} required maxLength={80} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="starts_on">Starts</Label>
          <Input id="starts_on" name="starts_on" type="date" defaultValue={cycle?.starts_on} required />
        </div>
        <div>
          <Label htmlFor="ends_on">Ends</Label>
          <Input id="ends_on" name="ends_on" type="date" defaultValue={cycle?.ends_on} required />
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-medium text-slate-700">Milestones (share of each member&apos;s target paid by)</legend>
        {[1, 2, 3].map((i) => {
          const m = cycle?.milestones.find((x) => x.seq === i);
          return (
            <div key={i} className="grid grid-cols-[auto_1fr_7rem] items-end gap-3">
              <span className="pb-3 text-sm font-semibold text-slate-500">{i}</span>
              <div>
                <Label htmlFor={`due_${i}`}>Due by</Label>
                <Input id={`due_${i}`} name={`due_${i}`} type="date" defaultValue={m?.due_on} required />
              </div>
              <div>
                <Label htmlFor={`pct_${i}`}>% of target</Label>
                <Input
                  id={`pct_${i}`}
                  name={`pct_${i}`}
                  type="number"
                  min={1}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={m?.cumulative_pct ?? DEFAULT_PCT[i - 1]}
                  readOnly={i === 3}
                  required
                />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-slate-500">The last milestone is always 100%: the full target.</p>
      </fieldset>

      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
