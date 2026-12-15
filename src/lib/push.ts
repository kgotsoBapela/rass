import "server-only";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/env";

export type PushSub = { id: string; endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; tag?: string };

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function isPushConfigured() {
  return VAPID_PUBLIC_KEY !== "" && Boolean(process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function configure() {
  if (configured) return;
  // Push services want a contact for the sender: the site's own address.
  const subject = SITE_URL.startsWith("https://") ? SITE_URL : "https://localhost";
  webpush.setVapidDetails(subject, VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY!);
  configured = true;
}

/**
 * Send one message to some phones. Phones that have turned reminders off or
 * been reset (the push service answers 404/410) are removed with `supabase`.
 * Returns how many phones got it.
 */
export async function sendPush(supabase: SupabaseClient, subs: PushSub[], message: PushMessage): Promise<number> {
  if (subs.length === 0) return 0;
  configure();
  const payload = JSON.stringify(message);
  const gone: string[] = [];
  let delivered = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
        delivered++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
        else console.error("push failed:", status, (err as Error).message);
      }
    }),
  );
  if (gone.length > 0) await supabase.from("push_subscriptions").delete().in("id", gone);
  return delivered;
}
