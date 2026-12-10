import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { ReceiptLink, formatDate } from "@/components/format";
import { ReverseButton } from "@/components/reverse-button";
import { MEMBER_COLUMNS, getCurrentMember, type Member } from "@/lib/auth";
import { METHOD_LABEL, listCycles, reversedIds, type Contribution } from "@/lib/data";
import { formatRand } from "@/lib/money";
import { pickCurrentCycle, todayInSA } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";
import { ContributionForm } from "./contribution-form";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Payments</h1>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <Payments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Payments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const sp = await searchParams;
  const today = todayInSA();
  const cycles = await listCycles();

  if (cycles.length === 0) {
    return (
      <Card className="text-sm text-slate-600">
        No cycle has been set up yet.{" "}
        {isAdmin && (
          <Link href="/cycles" className="font-medium text-peloton-800 hover:underline">
            Create one
          </Link>
        )}
      </Card>
    );
  }

  const requested = typeof sp.cycle === "string" ? cycles.find((c) => c.id === sp.cycle) : undefined;
  const cycle = requested ?? pickCurrentCycle(cycles, today)!;

  const supabase = await createClient();
  const [{ data: rows }, { data: members }] = await Promise.all([
    supabase
      .from("contributions")
      .select("id, member_id, cycle_id, amount_cents, paid_on, method, reference, note, proof_path, reverses_id, recorded_at")
      .eq("cycle_id", cycle.id)
      .order("paid_on", { ascending: false })
      .order("recorded_at", { ascending: false }),
    isAdmin
      ? supabase.from("members").select(MEMBER_COLUMNS).order("full_name")
      : Promise.resolve({ data: [me] }),
  ]);

  const list = (rows ?? []) as Contribution[];
  const reversed = reversedIds(list);
  const nameOf = new Map(((members ?? []) as Member[]).map((m) => [m.id, m.full_name || m.email]));
  const total = list.reduce((s, r) => s + Number(r.amount_cents), 0);

  return (
    <>
      {cycles.length > 1 && (
        <nav className="flex flex-wrap gap-2 text-sm">
          {cycles.map((c) => (
            <Link
              key={c.id}
              href={`/payments?cycle=${c.id}`}
              className={`rounded-full px-3 py-1 font-medium ${c.id === cycle.id ? "bg-peloton-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {isAdmin && (
        <Card>
          <h2 className="mb-4 text-base font-semibold">Record a payment</h2>
          <ContributionForm
            members={((members ?? []) as Member[])
              .filter((m) => m.status !== "left")
              .map((m) => ({ id: m.id, name: m.full_name || m.email }))}
            cycles={cycles.map((c) => ({ id: c.id, name: c.name }))}
            defaultCycleId={cycle.id}
            today={today}
          />
        </Card>
      )}

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold">
            {isAdmin ? "All payments" : "Your payments"} · {cycle.name}
          </h2>
          <span className="text-sm font-semibold">{formatRand(total)}</span>
        </div>
        {list.length === 0 && <Card className="text-sm text-slate-600">No payments recorded yet.</Card>}
        {list.map((r) => {
          const isReversal = r.reverses_id !== null;
          const wasReversed = reversed.has(r.id);
          return (
            <Card key={r.id} className={`p-4 ${wasReversed ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {isAdmin && <p className="truncate font-medium">{nameOf.get(r.member_id) ?? "Unknown member"}</p>}
                  <p className="text-sm text-slate-600">
                    {formatDate(r.paid_on)} · {METHOD_LABEL[r.method]}
                    {r.reference && ` · ${r.reference}`}
                  </p>
                  {r.note && <p className="text-sm text-slate-500">{r.note}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <ReceiptLink path={r.proof_path} />
                    {wasReversed && <span className="text-xs font-medium text-slate-500">Reversed</span>}
                    {isReversal && <span className="text-xs font-medium text-red-700">Reversal</span>}
                    {isAdmin && !isReversal && !wasReversed && <ReverseButton kind="contribution" id={r.id} />}
                  </div>
                </div>
                <p className={`shrink-0 font-semibold ${r.amount_cents < 0 ? "text-red-700" : ""}`}>
                  {formatRand(Number(r.amount_cents))}
                </p>
              </div>
            </Card>
          );
        })}
      </section>
    </>
  );
}
