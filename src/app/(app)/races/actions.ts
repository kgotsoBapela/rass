"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";
import { friendlyDbError, isDate, text } from "@/lib/forms";
import { parseRandToCents } from "@/lib/money";
import { cleanLink } from "@/lib/race-stats";
import { RACE_BUCKET } from "@/lib/races";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/components/ui";

const PHOTO_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_PHOTOS = 6;

function refreshRacePages() {
  revalidatePath("/");
  revalidatePath("/races");
  revalidatePath("/races/[id]", "page");
}

type RaceInput = {
  name: string;
  race_on: string;
  entries_close_on: string | null;
  cost_cents: number | null;
  distance_km: number | null;
  link: string | null;
};

function readRace(formData: FormData): RaceInput | { error: string } {
  const name = text(formData, "name", 120);
  const raceOn = text(formData, "race_on");
  const cost = text(formData, "cost");
  const rawLink = text(formData, "link");
  if (!name) return { error: "Give the race a name." };
  if (!isDate(raceOn)) return { error: "Pick the race date." };
  const closeOn = text(formData, "entries_close_on");
  if (closeOn && !isDate(closeOn)) return { error: "Pick the date entries close, or leave it blank." };
  if (closeOn && closeOn > raceOn) return { error: "Entries must close on or before race day." };

  let costCents: number | null = null;
  if (/^R?\s*0+([.,]0{1,2})?$/i.test(cost)) costCents = 0;
  else if (cost) {
    costCents = parseRandToCents(cost);
    if (costCents === null) return { error: "Enter the cost per rider, e.g. 850. Leave it blank if you don't know yet." };
  }
  const rawDistance = text(formData, "distance").replace(/\s*km$/i, "").replace(",", ".");
  let distanceKm: number | null = null;
  if (rawDistance) {
    distanceKm = Number(rawDistance);
    if (!Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 2000) {
      return { error: "Enter the distance in km, e.g. 202. Leave it blank if you don't know yet." };
    }
    distanceKm = Math.round(distanceKm * 10) / 10;
  }
  const link = cleanLink(rawLink);
  if (rawLink && !link) return { error: "That link doesn't look like a web address." };
  return { name, race_on: raceOn, entries_close_on: closeOn || null, cost_cents: costCents, distance_km: distanceKm, link };
}

async function uploadPhotos(supabase: SupabaseClient, raceId: string, formData: FormData): Promise<{ paths: string[]; error?: string }> {
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_PHOTOS) return { paths: [], error: `Add up to ${MAX_PHOTOS} pictures at a time.` };
  if (files.some((f) => !PHOTO_EXT[f.type])) return { paths: [], error: "Pictures must be JPG, PNG or WEBP." };

  const paths: string[] = [];
  for (const file of files) {
    const path = `${raceId}/${randomUUID()}.${PHOTO_EXT[file.type]}`;
    const { error } = await supabase.storage.from(RACE_BUCKET).upload(path, file, { contentType: file.type });
    if (error) {
      await removeFiles(supabase, paths);
      return { paths: [], error: `Picture upload failed: ${error.message}` };
    }
    paths.push(path);
  }
  return { paths };
}

async function removeFiles(supabase: SupabaseClient, paths: string[]) {
  if (paths.length > 0) await supabase.storage.from(RACE_BUCKET).remove(paths);
}

export async function createRace(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const input = readRace(formData);
  if ("error" in input) return input;

  // Pictures go up first, so a failed upload never leaves a half-made race.
  const supabase = await createClient();
  const id = randomUUID();
  const upload = await uploadPhotos(supabase, id, formData);
  if (upload.error) return { error: upload.error };

  const { error } = await supabase.from("races").insert({ id, ...input });
  if (error) {
    await removeFiles(supabase, upload.paths);
    return { error: friendlyDbError(error.message) };
  }
  if (upload.paths.length > 0) {
    const { error: photoError } = await supabase.from("race_photos").insert(upload.paths.map((path) => ({ race_id: id, path })));
    if (photoError) await removeFiles(supabase, upload.paths);
  }
  refreshRacePages();
  redirect(`/races/${id}`);
}

export async function updateRace(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(formData, "id");
  const input = readRace(formData);
  if ("error" in input) return input;

  const supabase = await createClient();
  const { data, error } = await supabase.from("races").update(input).eq("id", id).select("id");
  if (error) return { error: friendlyDbError(error.message) };
  if (!data?.length) return { error: "That race no longer exists." };

  const upload = await uploadPhotos(supabase, id, formData);
  if (upload.error) return { error: `Details saved, but: ${upload.error}` };
  if (upload.paths.length > 0) {
    const { error: photoError } = await supabase.from("race_photos").insert(upload.paths.map((path) => ({ race_id: id, path })));
    if (photoError) {
      await removeFiles(supabase, upload.paths);
      return { error: friendlyDbError(photoError.message) };
    }
  }
  refreshRacePages();
  return { ok: "Race saved." };
}

export async function deletePhoto(formData: FormData): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("race_photos").delete().eq("id", text(formData, "id")).select("path");
  await removeFiles(supabase, (data ?? []).map((p) => p.path as string));
  refreshRacePages();
}

export async function deleteRace(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(formData, "id");
  const supabase = await createClient();
  const { data: photos } = await supabase.from("race_photos").select("path").eq("race_id", id);
  const { error } = await supabase.from("races").delete().eq("id", id);
  if (error) return { error: friendlyDbError(error.message) };
  await removeFiles(supabase, (photos ?? []).map((p) => p.path as string));
  refreshRacePages();
  redirect("/races");
}

/** Tick or untick one rider for one race. Saved straight away. */
export async function setRider(raceId: string, memberId: string, rode: boolean): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = rode
    ? await supabase
        .from("race_entries")
        .upsert({ race_id: raceId, member_id: memberId }, { onConflict: "race_id,member_id", ignoreDuplicates: true })
    : await supabase.from("race_entries").delete().eq("race_id", raceId).eq("member_id", memberId);
  if (error) return { error: friendlyDbError(error.message) };
  refreshRacePages();
  return {};
}
