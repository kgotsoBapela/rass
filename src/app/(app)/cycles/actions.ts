"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseRandToCents } from "@/lib/money";
import { friendlyDbError, isDate, text } from "@/lib/forms";
import type { FormState } from "@/components/ui";

type CycleInput = { name: string; starts: string; ends: string; due: string[]; pct: number[] };

function readCycle(formData: FormData): CycleInput | { error: string } {
  const name = text(formData, "name", 80);
  const starts = text(formData, "starts_on");
  const ends = text(formData, "ends_on");
  if (!name) return { error: "Give the cycle a name, e.g. “2027 savings”." };
  if (!isDate(starts) || !isDate(ends)) return { error: "Pick start and end dates." };
  if (ends <= starts) return { error: "The end date must be after the start date." };

  const due: string[] = [];
  const pct: number[] = [];
  for (const i of [1, 2, 3]) {
    const d = text(formData, `due_${i}`);
    const p = Number(text(formData, `pct_${i}`));
    if (!isDate(d)) return { error: `Pick a date for milestone ${i}.` };
    if (!Number.isFinite(p) || p <= 0 || p > 100) return { error: `Milestone ${i} needs a percentage between 1 and 100.` };
    due.push(d);
    pct.push(Math.round(p * 100) / 100);
  }
  if (pct[2] !== 100) return { error: "The last milestone must be 100%." };
  if (!(due[0] < due[1] && due[1] < due[2])) return { error: "Milestone dates must be in order." };
  if (!(pct[0] < pct[1] && pct[1] < pct[2])) return { error: "Milestone percentages must increase." };
  if (due[0] < starts || due[2] > ends) return { error: "Milestones must fall between the start and end dates." };
  return { name, starts, ends, due, pct };
}

export async function createCycle(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const input = readCycle(formData);
  if ("error" in input) return input;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_cycle", {
    p_name: input.name,
    p_starts_on: input.starts,
    p_ends_on: input.ends,
    p_due_on: input.due,
    p_pct: input.pct,
  });
  if (error) return { error: friendlyDbError(error.message) };

  revalidatePath("/cycles");
  redirect(`/cycles/${data}`);
}

export async function updateCycle(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(formData, "id");
  const input = readCycle(formData);
  if ("error" in input) return input;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_cycle", {
    p_cycle_id: id,
    p_name: input.name,
    p_starts_on: input.starts,
    p_ends_on: input.ends,
    p_due_on: input.due,
    p_pct: input.pct,
  });
  if (error) return { error: friendlyDbError(error.message) };

  revalidatePath(`/cycles/${id}`);
  revalidatePath("/");
  return { ok: "Cycle saved." };
}

export async function saveTargets(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const cycleId = text(formData, "cycle_id");
  if (!cycleId) return { error: "Missing cycle." };

  const rows: { cycle_id: string; member_id: string; target_cents: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("target_") || typeof value !== "string") continue;
    const memberId = key.slice("target_".length);
    if (value.trim() === "") continue; // left blank: no target yet
    const cents = value.trim() === "0" ? 0 : parseRandToCents(value);
    if (cents === null) return { error: `“${value}” isn't a valid amount.` };
    rows.push({ cycle_id: cycleId, member_id: memberId, target_cents: cents });
  }
  if (rows.length === 0) return { error: "Enter at least one target." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("member_targets")
    .upsert(rows, { onConflict: "cycle_id,member_id" });
  if (error) return { error: friendlyDbError(error.message) };

  revalidatePath(`/cycles/${cycleId}`);
  revalidatePath("/");
  return { ok: `Saved ${rows.length} target${rows.length === 1 ? "" : "s"}.` };
}

export async function deleteCycle(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(formData, "id");
  if (!id) return { error: "Missing cycle." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_cycle", { p_cycle_id: id });
  if (error) {
    if (/payments recorded/i.test(error.message)) {
      return { error: "This cycle has payments recorded, so it can't be deleted. Payments are never removed from the ledger." };
    }
    return { error: friendlyDbError(error.message) };
  }

  for (const p of ["/cycles", "/", "/payments", "/members"]) revalidatePath(p);
  redirect("/cycles");
}
