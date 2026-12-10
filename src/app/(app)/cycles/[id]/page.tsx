import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { MEMBER_COLUMNS, requireAdmin, type Member } from "@/lib/auth";
import { getCycle, getCycleLedger } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { updateCycle } from "../actions";
import { CycleForm } from "../cycle-form";
import { DeleteCycle } from "./delete-cycle";
import { TargetsForm } from "./targets-form";

export const metadata: Metadata = { title: "Cycle" };

export default function CyclePage({ params }: PageProps<"/cycles/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/cycles" className="text-sm font-medium text-peloton-800 hover:underline">
        ← All cycles
      </Link>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <CycleAdmin params={params} />
      </Suspense>
    </div>
  );
}

async function CycleAdmin({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const cycle = await getCycle(id);
  if (!cycle) notFound();

  const supabase = await createClient();
  const [{ data: members }, { targetBy, paidBy }, { count: paymentCount }] = await Promise.all([
    supabase.from("members").select(MEMBER_COLUMNS).neq("status", "left").order("full_name"),
    getCycleLedger(id),
    supabase.from("contributions").select("id", { count: "exact", head: true }).eq("cycle_id", id),
  ]);

  const rows = ((members ?? []) as Member[]).map((m) => ({
    id: m.id,
    name: m.full_name || m.email,
    status: m.status,
    targetCents: targetBy.get(m.id) ?? null,
    paidCents: paidBy.get(m.id) ?? 0,
  }));

  return (
    <>
      <h1 className="font-display text-3xl font-extrabold">{cycle.name}</h1>

      <Card>
        <h2 className="text-base font-semibold">Member targets</h2>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          Each member&apos;s total for this cycle. The group target is the sum. Leave blank if a member isn&apos;t
          taking part.
        </p>
        <TargetsForm cycleId={cycle.id} rows={rows} />
      </Card>

      <Card>
        <h2 className="mb-4 text-base font-semibold">Dates and milestones</h2>
        <CycleForm action={updateCycle} cycle={cycle} submitLabel="Save cycle" />
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold">Delete cycle</h2>
        <DeleteCycle cycleId={cycle.id} cycleName={cycle.name} hasPayments={(paymentCount ?? 0) > 0} />
      </Card>
    </>
  );
}
