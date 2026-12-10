import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { ProgressBar, ReceiptLink, StatusPill, formatDate } from "@/components/format";
import { ReverseButton } from "@/components/reverse-button";
import { MEMBER_COLUMNS, requireAdmin, type Member } from "@/lib/auth";
import { METHOD_LABEL, getCurrentCycle, listCycles, reversedIds, type Contribution, type Refund } from "@/lib/data";
import { formatRand } from "@/lib/money";
import { computeProgress, todayInSA } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";
import { RefundForm } from "./refund-form";

export const metadata: Metadata = { title: "Member" };

export default function MemberPage({ params }: PageProps<"/members/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/members" className="text-sm font-medium text-peloton-800 hover:underline">
        ← All members
      </Link>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <MemberDetail params={params} />
      </Suspense>
    </div>
  );
}

async function MemberDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const today = todayInSA();

  const [{ data: member }, cycles, cycle, { data: contribs }, { data: refundRows }, { data: calc }] = await Promise.all([
    supabase.from("members").select(MEMBER_COLUMNS).eq("id", id).maybeSingle<Member>(),
    listCycles(),
    getCurrentCycle(),
    supabase
      .from("contributions")
      .select("id, member_id, cycle_id, amount_cents, paid_on, method, reference, note, proof_path, reverses_id, recorded_at")
      .eq("member_id", id)
      .order("paid_on", { ascending: false }),
    supabase
      .from("refunds")
      .select("id, member_id, amount_cents, calculated_cents, paid_on, method, reference, note, reverses_id, recorded_at")
      .eq("member_id", id)
      .order("paid_on", { ascending: false }),
    supabase.rpc("calculate_refund", { p_member_id: id }).maybeSingle<{
      member_contributed_cents: number;
      group_contributed_cents: number;
      pool_balance_cents: number;
      refund_cents: number;
    }>(),
  ]);
  if (!member) notFound();

  const contributions = (contribs ?? []) as Contribution[];
  const refunds = (refundRows ?? []) as Refund[];
  const cycleName = new Map(cycles.map((c) => [c.id, c.name]));
  const reversedC = reversedIds(contributions);
  const reversedR = reversedIds(refunds);
  const netRefunded = refunds.reduce((s, r) => s + Number(r.amount_cents), 0);

  let progress = null;
  if (cycle) {
    const { data: t } = await supabase
      .from("member_targets")
      .select("target_cents")
      .eq("cycle_id", cycle.id)
      .eq("member_id", id)
      .maybeSingle();
    const paid = contributions.filter((c) => c.cycle_id === cycle.id).reduce((s, c) => s + Number(c.amount_cents), 0);
    progress = computeProgress({
      targetCents: t ? Number(t.target_cents) : null,
      paidCents: paid,
      milestones: cycle.milestones,
      today,
      paused: member.status === "paused",
    });
  }

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-extrabold">{member.full_name || member.email}</h1>
        <p className="text-sm text-slate-500">
          {member.email} · joined {formatDate(member.joined_on)} · <span className="capitalize">{member.status}</span>
          {member.left_on && ` on ${formatDate(member.left_on)}`}
        </p>
        <p className="mt-1 text-sm">
          <Link href={`/reports/members/${member.id}`} className="font-medium text-peloton-800 hover:underline">
            Statement
          </Link>
        </p>
      </div>

      {cycle && progress && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">{cycle.name}</h2>
            <StatusPill status={progress.status} />
          </div>
          {progress.status === "no_target" ? (
            <p className="mt-2 text-sm text-slate-600">
              No target set.{" "}
              <Link href={`/cycles/${cycle.id}`} className="font-medium text-peloton-800 hover:underline">
                Set targets
              </Link>
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              <ProgressBar pct={progress.pctPaid} tone={progress.status === "behind" ? "amber" : "heat"} />
              <p className="text-sm text-slate-700">
                {formatRand(progress.paidCents)} of {formatRand(progress.targetCents)} · {formatRand(progress.remainingCents)} left
              </p>
              {progress.missed && (
                <p className="text-sm text-amber-800">
                  {formatRand(progress.missed.shortCents)} short of milestone {progress.missed.seq} ({formatDate(progress.missed.dueOn)})
                </p>
              )}
            </div>
          )}
        </Card>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Payments</h2>
        {contributions.length === 0 && <Card className="text-sm text-slate-600">No payments yet.</Card>}
        {contributions.map((r) => {
          const isReversal = r.reverses_id !== null;
          const wasReversed = reversedC.has(r.id);
          return (
            <Card key={r.id} className={`p-4 ${wasReversed ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 text-sm">
                  <p className="text-slate-700">
                    {formatDate(r.paid_on)} · {cycleName.get(r.cycle_id)} · {METHOD_LABEL[r.method]}
                    {r.reference && ` · ${r.reference}`}
                  </p>
                  {r.note && <p className="text-slate-500">{r.note}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <ReceiptLink path={r.proof_path} />
                    {wasReversed && <span className="text-xs font-medium text-slate-500">Reversed</span>}
                    {isReversal && <span className="text-xs font-medium text-red-700">Reversal</span>}
                    {!isReversal && !wasReversed && <ReverseButton kind="contribution" id={r.id} />}
                  </div>
                </div>
                <p className={`shrink-0 font-semibold ${r.amount_cents < 0 ? "text-red-700" : ""}`}>{formatRand(Number(r.amount_cents))}</p>
              </div>
            </Card>
          );
        })}
      </section>

      <Card>
        <h2 className="text-base font-semibold">Exit refund</h2>
        {refunds.length > 0 && (
          <ul className="mt-3 space-y-2">
            {refunds.map((r) => {
              const isReversal = r.reverses_id !== null;
              const wasReversed = reversedR.has(r.id);
              return (
                <li key={r.id} className={`rounded-lg bg-slate-50 p-3 text-sm ${wasReversed ? "opacity-60" : ""}`}>
                  <div className="flex justify-between gap-3">
                    <span>
                      {formatDate(r.paid_on)} · {METHOD_LABEL[r.method]}
                      {r.note && ` · ${r.note}`}
                    </span>
                    <span className="font-semibold">{formatRand(Number(r.amount_cents))}</span>
                  </div>
                  <div className="mt-1">
                    {wasReversed && <span className="text-xs font-medium text-slate-500">Reversed</span>}
                    {!isReversal && !wasReversed && <ReverseButton kind="refund" id={r.id} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {netRefunded > 0 ? (
          <p className="mt-3 text-sm text-slate-600">Refund of {formatRand(netRefunded)} already recorded.</p>
        ) : calc ? (
          <div className="mt-3 space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <p>
                Paid in (all cycles): <strong>{formatRand(Number(calc.member_contributed_cents))}</strong> of{" "}
                {formatRand(Number(calc.group_contributed_cents))} paid by current members
              </p>
              <p>Pool balance today: {formatRand(Number(calc.pool_balance_cents))}</p>
              <p className="mt-1 text-base">
                Calculated refund: <strong>{formatRand(Number(calc.refund_cents))}</strong>
              </p>
            </div>
            {member.status !== "left" && (
              <p className="text-sm text-amber-800">
                Remember to set this member&apos;s status to <strong>Left</strong> on the Members page as well.
              </p>
            )}
            {Number(calc.refund_cents) > 0 && (
              <RefundForm memberId={member.id} calculatedCents={Number(calc.refund_cents)} today={today} />
            )}
          </div>
        ) : null}
      </Card>
    </>
  );
}
