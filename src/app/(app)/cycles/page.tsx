import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { formatDate } from "@/components/format";
import { requireAdmin } from "@/lib/auth";
import { listCycles } from "@/lib/data";
import { todayInSA } from "@/lib/progress";
import { createCycle } from "./actions";
import { CycleForm } from "./cycle-form";

export const metadata: Metadata = { title: "Cycles" };

export default function CyclesPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Cycles</h1>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <CyclesAdmin />
      </Suspense>
    </div>
  );
}

async function CyclesAdmin() {
  await requireAdmin();
  const cycles = await listCycles();
  const today = todayInSA();

  return (
    <>
      {cycles.length > 0 && (
        <section className="space-y-2">
          {cycles.map((c) => {
            const state = today < c.starts_on ? "Upcoming" : today > c.ends_on ? "Ended" : "Running";
            return (
              <Link key={c.id} href={`/cycles/${c.id}`} className="block">
                <Card className="p-4 transition-colors hover:border-peloton-300">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-sm text-slate-500">
                        {formatDate(c.starts_on)} – {formatDate(c.ends_on)}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{state}</span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </section>
      )}

      <Card>
        <h2 className="text-base font-semibold">New cycle</h2>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          After creating it, set each member&apos;s target.
        </p>
        <CycleForm action={createCycle} submitLabel="Create cycle" />
      </Card>
    </>
  );
}
