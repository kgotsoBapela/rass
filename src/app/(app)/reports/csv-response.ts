import "server-only";
import { NextResponse } from "next/server";
import { slug, toCsv, type Cell } from "@/lib/csv";
import { todayInSA } from "@/lib/progress";

/** A private, never-cached CSV download named like "rass-dc-food-2026-12-03.csv". */
export function csvResponse(name: string, headers: string[], rows: Cell[][]) {
  const filename = `rass-dc-${slug(name)}-${todayInSA()}.csv`;
  return new NextResponse(toCsv(headers, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const notFoundResponse = () => new NextResponse("Not found", { status: 404 });
