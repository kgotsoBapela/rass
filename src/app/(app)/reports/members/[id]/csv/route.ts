import type { NextRequest } from "next/server";
import { getCurrentMember } from "@/lib/auth";
import { centsToDecimal } from "@/lib/csv";
import { getMemberStatement, memberName } from "@/lib/reports";
import { csvResponse, notFoundResponse } from "../../../csv-response";

export async function GET(_req: NextRequest, ctx: RouteContext<"/reports/members/[id]/csv">) {
  const me = await getCurrentMember();
  const { id } = await ctx.params;
  const s = await getMemberStatement(id, me);
  if (!s) return notFoundResponse();

  const headers = ["Date", "Type", "Cycle", "Method", "Reference", "Note", "Amount (R)", "Reversed"];
  const rows = s.entries.map((e) => [
    e.date,
    e.kind,
    e.cycleName,
    e.method,
    e.reference,
    e.note,
    centsToDecimal(e.amountCents),
    e.reversed ? "Yes" : "",
  ]);
  return csvResponse(`${memberName(s.member)} statement`, headers, rows);
}
