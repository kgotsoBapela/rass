import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Rider } from "@/lib/race-stats";

export type RacePhoto = { id: string; path: string; url: string | null };
export type Race = {
  id: string;
  name: string;
  race_on: string;
  cost_cents: number | null;
  distance_km: number | null;
  entries_close_on: string | null;
  link: string | null;
  photos: RacePhoto[];
  riderIds: string[];
};

export const RACE_BUCKET = "race-photos";
const COLUMNS =
  "id, name, race_on, cost_cents, distance_km, entries_close_on, link, race_photos(id, path, created_at), race_entries(member_id)";
// Until 0005 and 0006 have been run there is no distance or closing date; races still load without them.
const COLUMNS_WITHOUT_DISTANCE = "id, name, race_on, cost_cents, link, race_photos(id, path, created_at), race_entries(member_id)";
const missingDistance = (message: string) => /distance_km|entries_close_on/.test(message);

type Row = {
  id: string;
  name: string;
  race_on: string;
  cost_cents: number | null;
  distance_km?: number | string | null;
  entries_close_on?: string | null;
  link: string | null;
  race_photos: { id: string; path: string; created_at: string }[];
  race_entries: { member_id: string }[];
};

/** Photos are private, so each page load gets links that work for an hour. */
async function withPhotoUrls(rows: Row[]): Promise<Race[]> {
  const paths = rows.flatMap((r) => r.race_photos.map((p) => p.path));
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from(RACE_BUCKET).createSignedUrls(paths, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return rows.map(({ race_photos, race_entries, ...r }) => ({
    ...r,
    cost_cents: r.cost_cents === null ? null : Number(r.cost_cents),
    distance_km: r.distance_km == null ? null : Number(r.distance_km),
    entries_close_on: r.entries_close_on ?? null,
    photos: [...race_photos]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((p) => ({ id: p.id, path: p.path, url: urls.get(p.path) ?? null })),
    riderIds: race_entries.map((e) => e.member_id),
  }));
}

/** Every race, newest first. null when the races tables can't be read (migration 0004 not run yet). */
export async function listRaces(): Promise<Race[] | null> {
  const supabase = await createClient();
  let { data, error } = await supabase.from("races").select(COLUMNS).order("race_on", { ascending: false });
  if (error && missingDistance(error.message)) {
    const retry = await supabase.from("races").select(COLUMNS_WITHOUT_DISTANCE).order("race_on", { ascending: false });
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) {
    console.error("listRaces:", error.message);
    return null;
  }
  return withPhotoUrls((data ?? []) as Row[]);
}

export async function getRace(id: string): Promise<Race | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  let { data } = await supabase.from("races").select(COLUMNS).eq("id", id).maybeSingle();
  const { error } = data ? { error: null } : await supabase.from("races").select("distance_km").limit(0);
  if (error && missingDistance(error.message)) {
    data = (await supabase.from("races").select(COLUMNS_WITHOUT_DISTANCE).eq("id", id).maybeSingle()).data as typeof data;
  }
  return data ? (await withPhotoUrls([data as Row]))[0] : null;
}

/** Names of everyone in the team (not people who left). Visible to all members. */
export async function listRiders(): Promise<Rider[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rider_names");
  if (error) console.error("listRiders:", error.message);
  return ((data ?? []) as { id: string; full_name: string }[]).map((r) => ({ id: r.id, name: r.full_name || "Unnamed rider" }));
}
