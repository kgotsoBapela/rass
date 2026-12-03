import { requireAdmin } from "@/lib/auth";
import { centsToDecimal } from "@/lib/csv";
import { getLedger } from "@/lib/reports";
import { csvResponse } from "../../csv-response";

export async function GET() {
  await requireAdmin();
  const lines = await getLedger();
  const headers = [
    "Date",
    "Type",
    "Member",
    "Cycle",
    "Category",
    "Description / note",
    "Paid to",
    "Method",
    "Reference",
    "Pool amount (R)",
    "Status",
    "Recorded at",
    "Entry ID",
  ];
  const rows = lines.map((l) => [
    l.date,
    l.type,
    l.member,
    l.cycle,
    l.category,
    l.description,
    l.paidTo,
    l.method,
    l.reference,
    centsToDecimal(l.poolCents),
    l.status,
    l.recordedAt,
    l.id,
  ]);
  return csvResponse("full ledger", headers, rows);
}
