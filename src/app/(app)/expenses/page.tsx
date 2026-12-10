import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { ReceiptLink, formatDate } from "@/components/format";
import { ReverseButton } from "@/components/reverse-button";
import { getCurrentMember } from "@/lib/auth";
import { METHOD_LABEL, getPoolBalance, listCategories, reversedIds, type Expense } from "@/lib/data";
import { poolShare, shareOf } from "@/lib/groups";
import { formatRand } from "@/lib/money";
import { todayInSA } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";
import { CategoryForm, ExpenseForm } from "./expense-forms";

export const metadata: Metadata = { title: "Expenses" };

export default function ExpensesPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Expenses</h1>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <Expenses />
      </Suspense>
    </div>
  );
}

async function Expenses() {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const supabase = await createClient();
  const [{ data }, categories, pool] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, category_id, amount_cents, spent_on, description, paid_to, method, reference, receipt_path, reverses_id, recorded_at, categories(name)")
      .order("spent_on", { ascending: false })
      .order("recorded_at", { ascending: false })
      .limit(200),
    listCategories(),
    getPoolBalance(),
  ]);
  const list = (data ?? []) as unknown as Expense[];
  const reversed = reversedIds(list);
  const total = list.reduce((s, e) => s + Number(e.amount_cents), 0);
  // Riders see the team's money as percentages only; admins see rands.
  const share = poolShare(pool, total);
  const amount = (cents: number) => (isAdmin ? formatRand(cents) : `${shareOf(cents, share.base)}%`);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-sm text-slate-500">{isAdmin ? "Pool balance" : "Still in the pool"}</p>
          <p className="text-xl font-semibold">{isAdmin ? formatRand(pool) : `${share.poolPct}%`}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-slate-500">{isAdmin ? "Spent (shown below)" : "Spent so far"}</p>
          <p className="text-xl font-semibold">{isAdmin ? formatRand(total) : `${share.spentPct}%`}</p>
        </Card>
      </div>

      {isAdmin && (
        <Card>
          <h2 className="mb-4 text-base font-semibold">Record an expense</h2>
          <ExpenseForm categories={categories.filter((c) => c.active)} today={todayInSA()} />
          <details className="mt-5 border-t border-slate-100 pt-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">Categories</summary>
            <p className="mt-2 mb-3 text-sm text-slate-600">{categories.map((c) => c.name).join(", ")}</p>
            <CategoryForm />
          </details>
        </Card>
      )}

      <section className="space-y-2">
        {!isAdmin && list.length > 0 && (
          <p className="text-xs text-slate-500">Each expense is shown as a share of the team&apos;s money.</p>
        )}
        {list.length === 0 && <Card className="text-sm text-slate-600">No expenses recorded yet.</Card>}
        {list.map((e) => {
          const isReversal = e.reverses_id !== null;
          const wasReversed = reversed.has(e.id);
          return (
            <Card key={e.id} className={`p-4 ${wasReversed ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{e.description}</p>
                  <p className="text-sm text-slate-600">
                    {formatDate(e.spent_on)} · {e.categories?.name ?? "Uncategorised"} · {METHOD_LABEL[e.method]}
                    {e.paid_to && ` · ${e.paid_to}`}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-3">
                    <ReceiptLink path={e.receipt_path} label="View receipt" />
                    {wasReversed && <span className="text-xs font-medium text-slate-500">Reversed</span>}
                    {isReversal && <span className="text-xs font-medium text-red-700">Reversal</span>}
                    {isAdmin && !isReversal && !wasReversed && <ReverseButton kind="expense" id={e.id} />}
                  </div>
                </div>
                <p className={`shrink-0 font-semibold ${e.amount_cents < 0 ? "text-red-700" : ""}`}>
                  {amount(Number(e.amount_cents))}
                </p>
              </div>
            </Card>
          );
        })}
      </section>
    </>
  );
}
