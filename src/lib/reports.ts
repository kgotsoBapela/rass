import "server-only";
import { MEMBER_COLUMNS, type Member } from "@/lib/auth";
import {
  METHOD_LABEL,
  getCycle,
  getCycleSummary,
  listCycles,
  reversedIds,
  type Contribution,
  type CycleSummary,
  type CycleWithMilestones,
  type Expense,
  type Refund,
} from "@/lib/data";
import { computeProgress, todayInSA, type Progress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

const CONTRIBUTION_COLUMNS =
  "id, member_id, cycle_id, amount_cents, paid_on, method, reference, note, proof_path, reverses_id, recorded_at";
const REFUND_COLUMNS =
  "id, member_id, amount_cents, calculated_cents, paid_on, method, reference, note, reverses_id, recorded_at";
const EXPENSE_COLUMNS =
  "id, category_id, amount_cents, spent_on, description, paid_to, method, reference, receipt_path, reverses_id, recorded_at, categories(name)";

export const memberName = (m: Pick<Member, "full_name" | "email">) => m.full_name || m.email;

// ---------------------------------------------------------------------------
// Cycle statement (admins): every member's target, paid and milestone status.
// ---------------------------------------------------------------------------

export type CycleStatementRow = { member: Member; progress: Progress };

export type CycleStatement = {
  cycle: CycleWithMilestones;
  rows: CycleStatementRow[];
  summary: CycleSummary | null;
  expenses: Expense[];
  today: string;
};

/** Call only after requireAdmin(): it relies on admins reading every row. */
export async function getCycleStatement(cycleId: string): Promise<CycleStatement | null> {
  const cycle = await getCycle(cycleId);
  if (!cycle) return null;
  const supabase = await createClient();
  const today = todayInSA();

  const [{ data: members }, { data: targets }, { data: contribs }, summary, { data: expenses }] = await Promise.all([
    supabase.from("members").select(MEMBER_COLUMNS).order("full_name"),
    supabase.from("member_targets").select("member_id, target_cents").eq("cycle_id", cycleId),
    supabase.from("contributions").select("member_id, amount_cents").eq("cycle_id", cycleId),
    getCycleSummary(cycleId),
    supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS)
      .gte("spent_on", cycle.starts_on)
      .lte("spent_on", cycle.ends_on)
      .order("spent_on"),
  ]);

  const targetBy = new Map((targets ?? []).map((t) => [t.member_id as string, Number(t.target_cents)]));
  const paidBy = new Map<string, number>();
  for (const c of contribs ?? []) paidBy.set(c.member_id, (paidBy.get(c.member_id) ?? 0) + Number(c.amount_cents));

  // Everyone still in the group, plus anyone who left but had a target or paid in this cycle.
  const rows = ((members ?? []) as Member[])
    .filter((m) => m.status !== "left" || targetBy.has(m.id) || paidBy.has(m.id))
    .map((member) => ({
      member,
      progress: computeProgress({
        targetCents: targetBy.has(member.id) ? targetBy.get(member.id)! : null,
        paidCents: paidBy.get(member.id) ?? 0,
        milestones: cycle.milestones,
        today,
        paused: member.status === "paused",
      }),
    }))
    .sort((a, b) => memberName(a.member).localeCompare(memberName(b.member)));

  return { cycle, rows, summary, expenses: (expenses ?? []) as unknown as Expense[], today };
}

export const STATUS_LABEL: Record<Progress["status"], string> = {
  complete: "Target reached",
  on_track: "On track",
  behind: "Behind",
  paused: "Paused",
  no_target: "No target",
};

// ---------------------------------------------------------------------------
// Member statement: one member's targets, payments and refunds.
// Members may only open their own; admins may open anyone's.
// ---------------------------------------------------------------------------

export type MemberCycleLine = {
  cycle: CycleWithMilestones;
  progress: Progress;
};

export type StatementEntry = {
  id: string;
  date: string;
  kind: "Payment" | "Payment reversal" | "Refund" | "Refund reversal";
  cycleName: string;
  method: string;
  reference: string;
  note: string;
  amountCents: number;
  reversed: boolean;
  recordedAt: string;
};

export type MemberStatement = {
  member: Member;
  cycles: MemberCycleLine[];
  entries: StatementEntry[];
  totalPaidCents: number;
  totalRefundedCents: number;
  today: string;
};

export async function getMemberStatement(memberId: string, viewer: Member): Promise<MemberStatement | null> {
  if (viewer.role !== "admin" && viewer.id !== memberId) return null;
  const supabase = await createClient();
  const today = todayInSA();

  const [{ data: member }, cycles, { data: targets }, { data: contribs }, { data: refundRows }] = await Promise.all([
    supabase.from("members").select(MEMBER_COLUMNS).eq("id", memberId).maybeSingle<Member>(),
    listCycles(),
    supabase.from("member_targets").select("cycle_id, target_cents").eq("member_id", memberId),
    supabase.from("contributions").select(CONTRIBUTION_COLUMNS).eq("member_id", memberId).order("paid_on").order("recorded_at"),
    supabase.from("refunds").select(REFUND_COLUMNS).eq("member_id", memberId).order("paid_on").order("recorded_at"),
  ]);
  if (!member) return null;

  const contributions = (contribs ?? []) as Contribution[];
  const refunds = (refundRows ?? []) as Refund[];
  const targetBy = new Map((targets ?? []).map((t) => [t.cycle_id as string, Number(t.target_cents)]));
  const paidBy = new Map<string, number>();
  for (const c of contributions) paidBy.set(c.cycle_id, (paidBy.get(c.cycle_id) ?? 0) + Number(c.amount_cents));
  const cycleName = new Map(cycles.map((c) => [c.id, c.name]));

  const cycleLines = cycles
    .filter((c) => targetBy.has(c.id) || paidBy.has(c.id))
    .map((cycle) => ({
      cycle,
      progress: computeProgress({
        targetCents: targetBy.has(cycle.id) ? targetBy.get(cycle.id)! : null,
        paidCents: paidBy.get(cycle.id) ?? 0,
        milestones: cycle.milestones,
        today,
        paused: member.status === "paused",
      }),
    }));

  const reversedC = reversedIds(contributions);
  const reversedR = reversedIds(refunds);
  const entries: StatementEntry[] = [
    ...contributions.map((c) => ({
      id: c.id,
      date: c.paid_on,
      kind: (c.reverses_id ? "Payment reversal" : "Payment") as StatementEntry["kind"],
      cycleName: cycleName.get(c.cycle_id) ?? "",
      method: METHOD_LABEL[c.method],
      reference: c.reference,
      note: c.note,
      amountCents: Number(c.amount_cents),
      reversed: reversedC.has(c.id),
      recordedAt: c.recorded_at,
    })),
    ...refunds.map((r) => ({
      id: r.id,
      date: r.paid_on,
      kind: (r.reverses_id ? "Refund reversal" : "Refund") as StatementEntry["kind"],
      cycleName: "",
      method: METHOD_LABEL[r.method],
      reference: r.reference,
      note: r.note,
      amountCents: Number(r.amount_cents),
      reversed: reversedR.has(r.id),
      recordedAt: r.recorded_at,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date) || a.recordedAt.localeCompare(b.recordedAt));

  return {
    member,
    cycles: cycleLines,
    entries,
    totalPaidCents: contributions.reduce((s, c) => s + Number(c.amount_cents), 0),
    totalRefundedCents: refunds.reduce((s, r) => s + Number(r.amount_cents), 0),
    today,
  };
}

// ---------------------------------------------------------------------------
// Full ledger (admins): every payment, expense and refund, oldest first.
// Amounts are signed from the pool's point of view: money in is positive,
// money out is negative, so the column adds up to the pool balance.
// ---------------------------------------------------------------------------

export type LedgerLine = {
  date: string;
  type: string;
  member: string;
  cycle: string;
  category: string;
  description: string;
  paidTo: string;
  method: string;
  reference: string;
  poolCents: number;
  status: string;
  recordedAt: string;
  id: string;
};

/** Call only after requireAdmin(). */
export async function getLedger(): Promise<LedgerLine[]> {
  const supabase = await createClient();
  const [{ data: members }, cycles, { data: contribs }, { data: expenseRows }, { data: refundRows }] = await Promise.all([
    supabase.from("members").select("id, full_name, email"),
    listCycles(),
    supabase.from("contributions").select(CONTRIBUTION_COLUMNS),
    supabase.from("expenses").select(EXPENSE_COLUMNS),
    supabase.from("refunds").select(REFUND_COLUMNS),
  ]);

  const nameOf = new Map((members ?? []).map((m) => [m.id as string, memberName(m)]));
  const cycleName = new Map(cycles.map((c) => [c.id, c.name]));
  const contributions = (contribs ?? []) as Contribution[];
  const expenses = (expenseRows ?? []) as unknown as Expense[];
  const refunds = (refundRows ?? []) as Refund[];
  const revC = reversedIds(contributions);
  const revE = reversedIds(expenses);
  const revR = reversedIds(refunds);
  const status = (isReversal: boolean, wasReversed: boolean) =>
    isReversal ? "Reversal" : wasReversed ? "Reversed" : "";

  const lines: LedgerLine[] = [
    ...contributions.map((c) => ({
      date: c.paid_on,
      type: c.reverses_id ? "Payment reversal" : "Payment",
      member: nameOf.get(c.member_id) ?? "",
      cycle: cycleName.get(c.cycle_id) ?? "",
      category: "",
      description: c.note,
      paidTo: "",
      method: METHOD_LABEL[c.method],
      reference: c.reference,
      poolCents: Number(c.amount_cents),
      status: status(c.reverses_id !== null, revC.has(c.id)),
      recordedAt: c.recorded_at,
      id: c.id,
    })),
    ...expenses.map((e) => ({
      date: e.spent_on,
      type: e.reverses_id ? "Expense reversal" : "Expense",
      member: "",
      cycle: "",
      category: e.categories?.name ?? "",
      description: e.description,
      paidTo: e.paid_to,
      method: METHOD_LABEL[e.method],
      reference: e.reference,
      poolCents: -Number(e.amount_cents),
      status: status(e.reverses_id !== null, revE.has(e.id)),
      recordedAt: e.recorded_at,
      id: e.id,
    })),
    ...refunds.map((r) => ({
      date: r.paid_on,
      type: r.reverses_id ? "Refund reversal" : "Refund",
      member: nameOf.get(r.member_id) ?? "",
      cycle: "",
      category: "",
      description: r.note,
      paidTo: "",
      method: METHOD_LABEL[r.method],
      reference: r.reference,
      poolCents: -Number(r.amount_cents),
      status: status(r.reverses_id !== null, revR.has(r.id)),
      recordedAt: r.recorded_at,
      id: r.id,
    })),
  ];
  return lines.sort((a, b) => a.date.localeCompare(b.date) || a.recordedAt.localeCompare(b.recordedAt));
}
