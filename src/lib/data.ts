import "server-only";
import { createClient } from "@/lib/supabase/server";
import { pickCurrentCycle, todayInSA, type Milestone } from "@/lib/progress";

export type Cycle = { id: string; name: string; starts_on: string; ends_on: string };
export type CycleWithMilestones = Cycle & { milestones: Milestone[] };
export type PaymentMethod = "eft" | "cash" | "card" | "other";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  eft: "EFT",
  cash: "Cash",
  card: "Card",
  other: "Other",
};

export type Contribution = {
  id: string;
  member_id: string;
  cycle_id: string;
  amount_cents: number;
  paid_on: string;
  method: PaymentMethod;
  reference: string;
  note: string;
  proof_path: string | null;
  reverses_id: string | null;
  recorded_at: string;
};

export type Expense = {
  id: string;
  category_id: string;
  amount_cents: number;
  spent_on: string;
  description: string;
  paid_to: string;
  method: PaymentMethod;
  reference: string;
  receipt_path: string | null;
  reverses_id: string | null;
  recorded_at: string;
  categories: { name: string } | null;
};

export type Refund = {
  id: string;
  member_id: string;
  amount_cents: number;
  calculated_cents: number | null;
  paid_on: string;
  method: PaymentMethod;
  reference: string;
  note: string;
  reverses_id: string | null;
  recorded_at: string;
};

export type CycleSummary = {
  group_target_cents: number;
  group_paid_cents: number;
  member_count: number;
  pool_balance_cents: number;
  spent_cents: number;
};

const CYCLE_COLUMNS = "id, name, starts_on, ends_on, milestones(seq, due_on, cumulative_pct)";

export async function listCycles(): Promise<CycleWithMilestones[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cycles")
    .select(CYCLE_COLUMNS)
    .order("starts_on", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(normaliseCycle);
}

export async function getCycle(id: string): Promise<CycleWithMilestones | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("cycles").select(CYCLE_COLUMNS).eq("id", id).maybeSingle();
  return data ? normaliseCycle(data) : null;
}

/** The cycle running today, else the next one, else the latest past one. */
export async function getCurrentCycle(): Promise<CycleWithMilestones | null> {
  return pickCurrentCycle(await listCycles(), todayInSA());
}

function normaliseCycle(c: {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  milestones: { seq: number; due_on: string; cumulative_pct: number | string }[] | null;
}): CycleWithMilestones {
  return {
    id: c.id,
    name: c.name,
    starts_on: c.starts_on,
    ends_on: c.ends_on,
    milestones: (c.milestones ?? [])
      .map((m) => ({ seq: m.seq, due_on: m.due_on, cumulative_pct: Number(m.cumulative_pct) }))
      .sort((a, b) => a.seq - b.seq),
  };
}

export async function getCycleSummary(cycleId: string): Promise<CycleSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cycle_summary", { p_cycle_id: cycleId }).maybeSingle<CycleSummary>();
  if (error || !data) return null;
  return {
    group_target_cents: Number(data.group_target_cents),
    group_paid_cents: Number(data.group_paid_cents),
    member_count: Number(data.member_count),
    pool_balance_cents: Number(data.pool_balance_cents),
    spent_cents: Number(data.spent_cents),
  };
}

export async function getPoolBalance(): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("pool_balance_cents");
  return Number(data ?? 0);
}

/**
 * Targets and net paid per member for a cycle. RLS limits a member to their
 * own row; admins get everyone.
 */
export async function getCycleLedger(cycleId: string) {
  const supabase = await createClient();
  const [targets, contributions] = await Promise.all([
    supabase.from("member_targets").select("member_id, target_cents").eq("cycle_id", cycleId),
    supabase.from("contributions").select("member_id, amount_cents").eq("cycle_id", cycleId),
  ]);
  const targetBy = new Map<string, number>();
  for (const t of targets.data ?? []) targetBy.set(t.member_id, Number(t.target_cents));
  const paidBy = new Map<string, number>();
  for (const c of contributions.data ?? []) {
    paidBy.set(c.member_id, (paidBy.get(c.member_id) ?? 0) + Number(c.amount_cents));
  }
  return { targetBy, paidBy };
}

/** IDs of entries that have been reversed, from a list of ledger rows. */
export function reversedIds(rows: { reverses_id: string | null }[]): Set<string> {
  return new Set(rows.flatMap((r) => (r.reverses_id ? [r.reverses_id] : [])));
}

export async function listCategories(): Promise<{ id: string; name: string; active: boolean }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, active").order("name");
  return data ?? [];
}
