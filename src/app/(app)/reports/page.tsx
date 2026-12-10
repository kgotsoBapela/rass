import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { formatDate } from "@/components/format";
import { getCurrentMember } from "@/lib/auth";
import { listCycles } from "@/lib/data";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Reports</h1>
      <Suspense fallback={<Card className="h-40 animate-pulse">{null}</Card>}>
        <Reports />
      </Suspense>
    </div>
  );
}

const linkCls = "font-medium text-peloton-800 hover:underline";

async function Reports() {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const cycles = isAdmin ? await listCycles() : [];

  return (
    <>
      <Card>
        <h2 className="text-base font-semibold">{isAdmin ? "Your own statement" : "Your statement"}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your targets, every payment and any refund, with totals. Print it, save it as a PDF or download it as a
          spreadsheet.
        </p>
        <p className="mt-3 text-sm">
          <Link href={`/reports/members/${me.id}`} className={linkCls}>
            Open my statement
          </Link>
        </p>
      </Card>

      {isAdmin && (
        <>
          <Card>
            <h2 className="text-base font-semibold">Cycle statements</h2>
            <p className="mt-1 text-sm text-slate-600">
              Each member&apos;s target, amount paid and milestone status for one cycle, with group totals and the
              cycle&apos;s expenses.
            </p>
            {cycles.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No cycles yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {cycles.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/reports/cycles/${c.id}`} className={linkCls}>
                      {c.name}
                    </Link>
                    <span className="text-slate-500">
                      {formatDate(c.starts_on)} – {formatDate(c.ends_on)} ·{" "}
                      <a href={`/reports/cycles/${c.id}/csv`} className={linkCls}>
                        CSV
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Member statements</h2>
            <p className="mt-1 text-sm text-slate-600">
              Open a member from{" "}
              <Link href="/members" className={linkCls}>
                Members
              </Link>{" "}
              and choose <strong>Statement</strong>.
            </p>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Full ledger</h2>
            <p className="mt-1 text-sm text-slate-600">
              Every payment, expense and refund, including reversals, oldest first. Money in is positive and money out
              is negative, so the amount column adds up to the pool balance.
            </p>
            <p className="mt-3 text-sm">
              <a href="/reports/ledger/csv" className={linkCls}>
                Download full ledger (CSV)
              </a>
            </p>
          </Card>
        </>
      )}
    </>
  );
}
