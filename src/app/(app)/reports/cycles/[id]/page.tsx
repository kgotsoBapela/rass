import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { StatusPill, formatDate } from "@/components/format";
import { requireAdmin } from "@/lib/auth";
import { formatRand, percentOf } from "@/lib/money";
import { getCycleStatement, memberName } from "@/lib/reports";
import { ReportTools } from "../../report-tools";

export const metadata: Metadata = { title: "Cycle statement" };

export default function CycleStatementPage({ params }: PageProps<"/reports/cycles/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/reports" className="text-sm font-medium text-peloton-800 hover:underline print:hidden">
        ← Reports
      </Link>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <Statement params={params} />
      </Suspense>
    </div>
  );
}

const th = "px-2 py-2 text-left font-medium text-slate-600";
const thR = "px-2 py-2 text-right font-medium text-slate-600";
const td = "px-2 py-2";
const tdR = "px-2 py-2 text-right tabular-nums";

async function Statement({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const s = await getCycleStatement(id);
  if (!s) notFound();
  const { cycle, rows, summary, expenses, today } = s;

  const targeted = rows.filter((r) => r.progress.status !== "no_target");
  const groupTarget = targeted.reduce((t, r) => t + r.progress.targetCents, 0);
  const groupPaid = rows.reduce((t, r) => t + r.progress.paidCents, 0);
  const spent = expenses.reduce((t, e) => t + Number(e.amount_cents), 0);

  return (
    <>
      <div className="space-y-1">
        <p className="text-sm text-slate-500">RASS-DC cycle statement</p>
        <h1 className="font-display text-3xl font-extrabold">{cycle.name}</h1>
        <p className="text-sm text-slate-600">
          {formatDate(cycle.starts_on)} – {formatDate(cycle.ends_on)} · as at {formatDate(today)}
        </p>
      </div>

      <ReportTools csvHref={`/reports/cycles/${cycle.id}/csv`} />

      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="text-base font-semibold">Totals</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Group target</dt>
            <dd className="font-semibold">{formatRand(groupTarget)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Paid</dt>
            <dd className="font-semibold">{formatRand(groupPaid)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Still to pay</dt>
            <dd className="font-semibold">{formatRand(targeted.reduce((t, r) => t + r.progress.remainingCents, 0))}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Spent in this period</dt>
            <dd className="font-semibold">{formatRand(spent)}</dd>
          </div>
        </dl>
        {summary && (
          <p className="mt-3 text-xs text-slate-500">
            Pool balance today (all cycles): {formatRand(summary.pool_balance_cents)}. Totals here include members who
            have left; the dashboard leaves them out.
          </p>
        )}
      </Card>

      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="text-base font-semibold">Milestones</h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-700">
          {cycle.milestones.map((m) => (
            <li key={m.seq}>
              {m.seq}. {m.cumulative_pct}% by {formatDate(m.due_on)} · group needs{" "}
              {formatRand(targeted.reduce((t, r) => t + percentOf(r.progress.targetCents, m.cumulative_pct), 0))}
              {m.due_on < today ? " (past)" : ""}
            </li>
          ))}
        </ul>
      </Card>

      <Card className="overflow-x-auto p-0 print:border-0 print:shadow-none">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="border-b border-slate-200">
            <tr>
              <th className={th}>Member</th>
              <th className={thR}>Target</th>
              <th className={thR}>Paid</th>
              <th className={thR}>Left to pay</th>
              <th className={thR}>%</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ member, progress: p }) => (
              <tr key={member.id}>
                <td className={td}>
                  <Link href={`/reports/members/${member.id}`} className="font-medium hover:underline">
                    {memberName(member)}
                  </Link>
                  {member.status !== "active" && <span className="ml-1 text-xs capitalize text-slate-500">({member.status})</span>}
                  {p.missed && (
                    <p className="text-xs text-amber-800">
                      {formatRand(p.missed.shortCents)} short of milestone {p.missed.seq}
                    </p>
                  )}
                </td>
                <td className={tdR}>{p.status === "no_target" ? "—" : formatRand(p.targetCents)}</td>
                <td className={tdR}>{formatRand(p.paidCents)}</td>
                <td className={tdR}>{p.status === "no_target" ? "—" : formatRand(p.remainingCents)}</td>
                <td className={tdR}>{p.status === "no_target" ? "—" : `${p.pctPaid}%`}</td>
                <td className={td}>
                  <StatusPill status={p.status} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-2 py-4 text-slate-600">
                  No members yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="text-base font-semibold">Expenses in this period</h2>
        {expenses.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">None.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {expenses.map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span>
                  {formatDate(e.spent_on)} · {e.description}
                  {e.categories?.name && <span className="text-slate-500"> · {e.categories.name}</span>}
                  {e.reverses_id && <span className="text-red-700"> · reversal</span>}
                </span>
                <span className="shrink-0 tabular-nums">{formatRand(Number(e.amount_cents))}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
