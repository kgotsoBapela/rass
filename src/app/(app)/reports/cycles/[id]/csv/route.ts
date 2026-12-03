import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { centsToDecimal } from "@/lib/csv";
import { percentOf } from "@/lib/money";
import { STATUS_LABEL, getCycleStatement, memberName } from "@/lib/reports";
import { csvResponse, notFoundResponse } from "../../../csv-response";

export async function GET(_req: NextRequest, ctx: RouteContext<"/reports/cycles/[id]/csv">) {
  await requireAdmin();
  const { id } = await ctx.params;
  const s = await getCycleStatement(id);
  if (!s) return notFoundResponse();

  const ms = s.cycle.milestones;
  const headers = [
    "Member",
    "Email",
    "Member status",
    "Target (R)",
    "Paid (R)",
    "Left to pay (R)",
    "% paid",
    "Progress",
    ...ms.map((m) => `Milestone ${m.seq} due ${m.due_on} (${m.cumulative_pct}%) still needed (R)`),
  ];
  const rows = s.rows.map(({ member, progress: p }) => {
    const hasTarget = p.status !== "no_target";
    return [
      memberName(member),
      member.email,
      member.status,
      hasTarget ? centsToDecimal(p.targetCents) : "",
      centsToDecimal(p.paidCents),
      hasTarget ? centsToDecimal(p.remainingCents) : "",
      hasTarget ? p.pctPaid : "",
      STATUS_LABEL[p.status],
      ...ms.map((m) =>
        hasTarget
          ? centsToDecimal(Math.max(percentOf(p.targetCents, m.cumulative_pct) - p.paidCents, 0))
          : "",
      ),
    ];
  });
  return csvResponse(`${s.cycle.name} statement`, headers, rows);
}
