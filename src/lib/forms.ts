import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const METHODS = ["eft", "cash", "card", "other"] as const;

export function text(formData: FormData, name: string, max = 500): string {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export function isDate(s: string) {
  return DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Upload an optional proof/receipt file to the private "receipts" bucket.
 * Returns the stored path, null when no file was chosen, or an error message.
 */
export async function uploadReceipt(
  supabase: SupabaseClient,
  file: FormDataEntryValue | null,
  folder: string,
): Promise<{ path: string | null; error?: string }> {
  if (!(file instanceof File) || file.size === 0) return { path: null };
  if (file.size > MAX_BYTES) return { path: null, error: "File is larger than 5 MB." };
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { path: null, error: "Upload a photo (JPG, PNG, WEBP, HEIC) or a PDF." };
  }
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const path = `${folder}/${randomUUID()}.${ext || "bin"}`;
  const { error } = await supabase.storage.from("receipts").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) return { path: null, error: `Upload failed: ${error.message}` };
  return { path };
}

/** Turn database errors into something a treasurer can act on. */
export function friendlyDbError(message: string): string {
  if (/row-level security|permission denied|Admins only/i.test(message)) return "Only admins can do that.";
  if (/reverses_id_key|duplicate key/i.test(message)) return "That entry has already been reversed.";
  return message;
}
