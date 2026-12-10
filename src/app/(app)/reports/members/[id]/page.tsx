import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { StatusPill, formatDate } from "@/components/format";
import { getCurrentMember } from "@/lib/auth";
import { formatRand } from "@/lib/money";
import { getMemberStatement, memberName } from "@/lib/reports";
import { ReportTools } from "../../report-tools";

export const metadata: Metadata = { title: "Statement" };

export default function MemberStatementPage({ params }: PageProps<"/reports/members/[id]">) {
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

async function Statement({ params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentMember();
  const { id } = await params;
  const s = await getMemberStatement(id, me);
  if (!s) notFound();
  const { member, cycles, entries, totalPaidCents, totalRefundedCents, today } = s;

  return (
    <>
      <div className="space-y-1">
        <p className="text-sm text-slate-500">RASS-DC member statement</p>
        <h1 className="font-display text-3xl font-extrabold">{memberName(member)}</h1>
        <p className="text-sm text-slate-600">
          {member.email} · joined {formatDate(member.joined_on)} · <span className="capitalize">{member.status}</span>
          {member.left_on && ` on ${formatDate(member.left_on)}`} · as at {formatDate(today)}
        </p>
      </div>

      <ReportTools csvHref={`/reports/members/${member.id}/csv`} />

      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="text-base font-semibold">Summary</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div>
            <dt className="text-slate-500">Paid in (all cycles)</dt>
            <dd className="font-semibold">{formatRand(totalPaidCents)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Refunded</dt>
            <dd className="font-semibold">{formatRand(totalRefundedCents)}</dd>
          </div>
        </dl>
      </Card>

      <Card className="overflow-x-auto p-0 print:border-0 print:shadow-none">
        <h2 className="px-5 pt-5 text-base font-semibold print:px-0">Cycles</h2>
        {cycles.length === 0 ? (
          <p className="px-5 pb-5 pt-2 text-sm text-slate-600">No targets or payments yet.</p>
        ) : (
          <table className="mt-2 w-full min-w-[32rem] text-sm">
            <thead className="border-b border-slate-200">
              <tr>
                <th className="px-5 py-2 text-left font-medium text-slate-600 print:px-2">Cycle</th>
                <th className="px-2 py-2 text-right font-medium text-slate-600">Target</th>
                <th className="px-2 py-2 text-right font-medium text-slate-600">Paid</th>
                <th className="px-2 py-2 text-right font-medium text-slate-600">Left to pay</th>
                <th className="px-2 py-2 text-left font-medium text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cycles.map(({ cycle, progress: p }) => (
                <tr key={cycle.id}>
                  <td className="px-5 py-2 print:px-2">
                    <span className="font-medium">{cycle.name}</span>
                    {p.next && p.status !== "complete" && (
                      <p className="text-xs text-slate-500">
                        {formatRand(p.next.stillNeededCents)} more by {formatDate(p.next.dueOn)} (milestone {p.next.seq})
                      </p>
                    )}
                    {p.missed && (
                      <p className="text-xs text-amber-800">
                        {formatRand(p.missed.shortCents)} short of milestone {p.missed.seq}
                      </p>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{p.status === "no_target" ? "—" : formatRand(p.targetCents)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{formatRand(p.paidCents)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{p.status === "no_target" ? "—" : formatRand(p.remainingCents)}</td>
                  <td className="px-2 py-2">
                    <StatusPill status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="text-base font-semibold">Transactions</h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">None yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {entries.map((e) => (
              <li key={e.id} className={`flex justify-between gap-3 py-2 ${e.reversed ? "text-slate-400" : ""}`}>
                <span className="min-w-0">
                  {formatDate(e.date)} · {e.kind}
                  {e.cycleName && ` · ${e.cycleName}`} · {e.method}
                  {e.reference && ` · ${e.reference}`}
                  {e.reversed && " · reversed"}
                  {e.note && <span className="block text-xs text-slate-500">{e.note}</span>}
                </span>
                <span className={`shrink-0 tabular-nums ${e.amountCents < 0 ? "text-red-700" : ""}`}>
                  {formatRand(e.amountCents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
