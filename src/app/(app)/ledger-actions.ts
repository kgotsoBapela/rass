"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseRandToCents } from "@/lib/money";
import { todayInSA } from "@/lib/progress";
import { METHODS, friendlyDbError, isDate, text, uploadReceipt } from "@/lib/forms";
import type { FormState } from "@/components/ui";

function readMethod(formData: FormData) {
  const m = text(formData, "method");
  return (METHODS as readonly string[]).includes(m) ? (m as (typeof METHODS)[number]) : null;
}

function refreshLedgerPages() {
  for (const p of ["/", "/payments", "/expenses", "/members"]) revalidatePath(p);
  revalidatePath("/members/[id]", "page");
}

// ---------------------------------------------------------------------------
// Contributions
// ---------------------------------------------------------------------------
export async function recordContribution(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const memberId = text(formData, "member_id");
  const cycleId = text(formData, "cycle_id");
  const cents = parseRandToCents(text(formData, "amount"));
  const paidOn = text(formData, "paid_on");
  const method = readMethod(formData);

  if (!memberId) return { error: "Choose the member who paid." };
  if (!cycleId) return { error: "Choose the cycle." };
  if (cents === null) return { error: "Enter the amount paid, e.g. 500 or 1 250.50." };
  if (!isDate(paidOn)) return { error: "Pick the date it was paid." };
  if (paidOn > todayInSA()) return { error: "The payment date can't be in the future." };
  if (!method) return { error: "Choose how it was paid." };

  const supabase = await createClient();
  const upload = await uploadReceipt(supabase, formData.get("proof"), `contributions/${memberId}`);
  if (upload.error) return { error: upload.error };

  const { error } = await supabase.from("contributions").insert({
    member_id: memberId,
    cycle_id: cycleId,
    amount_cents: cents,
    paid_on: paidOn,
    method,
    reference: text(formData, "reference", 100),
    note: text(formData, "note", 300),
    proof_path: upload.path,
  });
  if (error) return { error: friendlyDbError(error.message) };

  refreshLedgerPages();
  return { ok: "Payment recorded." };
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
export async function recordExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const categoryId = text(formData, "category_id");
  const cents = parseRandToCents(text(formData, "amount"));
  const spentOn = text(formData, "spent_on");
  const description = text(formData, "description", 200);
  const method = readMethod(formData);

  if (!categoryId) return { error: "Choose a category." };
  if (cents === null) return { error: "Enter the amount spent." };
  if (!isDate(spentOn)) return { error: "Pick the date of the expense." };
  if (spentOn > todayInSA()) return { error: "The expense date can't be in the future." };
  if (!description) return { error: "Describe what the money was for." };
  if (!method) return { error: "Choose how it was paid." };

  const supabase = await createClient();
  const upload = await uploadReceipt(supabase, formData.get("receipt"), "expenses");
  if (upload.error) return { error: upload.error };

  const { error } = await supabase.from("expenses").insert({
    category_id: categoryId,
    amount_cents: cents,
    spent_on: spentOn,
    description,
    paid_to: text(formData, "paid_to", 120),
    method,
    reference: text(formData, "reference", 100),
    receipt_path: upload.path,
  });
  if (error) return { error: friendlyDbError(error.message) };

  refreshLedgerPages();
  return { ok: "Expense recorded." };
}

export async function addCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const name = text(formData, "name", 60);
  if (!name) return { error: "Enter a category name." };
  const supabase = await createClient();
  const { error } = await supabase.from("categories").insert({ name });
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "That category already exists." : friendlyDbError(error.message) };
  revalidatePath("/expenses");
  return { ok: `Added “${name}”.` };
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------
export async function recordRefund(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const memberId = text(formData, "member_id");
  const cents = parseRandToCents(text(formData, "amount"));
  const paidOn = text(formData, "paid_on");
  const method = readMethod(formData);
  const note = text(formData, "note", 300);
  const calculated = Number(text(formData, "calculated_cents"));

  if (!memberId) return { error: "Missing member." };
  if (cents === null) return { error: "Enter the refund amount." };
  if (!isDate(paidOn)) return { error: "Pick the date the refund was paid." };
  if (!method) return { error: "Choose how it was paid." };
  if (Number.isFinite(calculated) && cents !== calculated && !note) {
    return { error: "The amount differs from the calculated refund. Add a note explaining why." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("refunds").insert({
    member_id: memberId,
    amount_cents: cents,
    calculated_cents: Number.isFinite(calculated) ? calculated : null,
    paid_on: paidOn,
    method,
    reference: text(formData, "reference", 100),
    note,
  });
  if (error) return { error: friendlyDbError(error.message) };

  refreshLedgerPages();
  return { ok: "Refund recorded." };
}

// ---------------------------------------------------------------------------
// Reversals: insert an equal and opposite entry. Nothing is ever edited.
// ---------------------------------------------------------------------------
const LEDGER = {
  contribution: { table: "contributions", copy: ["member_id", "cycle_id", "method"], dateCol: "paid_on", noteCol: "note" },
  expense: { table: "expenses", copy: ["category_id", "method", "paid_to"], dateCol: "spent_on", noteCol: "description" },
  refund: { table: "refunds", copy: ["member_id", "method"], dateCol: "paid_on", noteCol: "note" },
} as const;

export async function reverseEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const kind = text(formData, "kind") as keyof typeof LEDGER;
  const id = text(formData, "id");
  const reason = text(formData, "reason", 200);
  const spec = LEDGER[kind];
  if (!spec || !id) return { error: "Missing entry." };
  if (!reason) return { error: "Say why it's being reversed." };

  const supabase = await createClient();
  const { data: orig, error: readError } = await supabase.from(spec.table).select("*").eq("id", id).single();
  if (readError || !orig) return { error: "Entry not found." };

  const row: Record<string, unknown> = {
    reverses_id: id,
    amount_cents: -Number(orig.amount_cents),
    [spec.dateCol]: todayInSA(),
    [spec.noteCol]: `Reversal: ${reason}`,
  };
  for (const col of spec.copy) row[col] = orig[col];

  const { error } = await supabase.from(spec.table).insert(row);
  if (error) return { error: friendlyDbError(error.message) };

  refreshLedgerPages();
  return { ok: "Reversed." };
}
