"use server";

import { getCurrentMember } from "@/lib/auth";
import { isPushConfigured, sendPush, type PushSub } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";

type Result = { error?: string; ok?: string };

/** Remember this phone so the signed-in rider gets race reminders on it. */
export async function savePushSubscription(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }): Promise<Result> {
  await getCurrentMember();
  const { endpoint, keys } = sub ?? {};
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || endpoint.length > 1000 || !keys?.p256dh || !keys?.auth) {
    return { error: "This phone sent an unusable subscription. Please try again." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: String(keys.p256dh).slice(0, 200),
    p_auth: String(keys.auth).slice(0, 100),
  });
  if (error) {
    console.error("savePushSubscription:", error.message);
    return { error: "Reminders couldn't be turned on. Please try again later." };
  }
  return { ok: "on" };
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  await getCurrentMember();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: "off" };
}

/** Send a test reminder to every phone the signed-in rider turned reminders on for. */
export async function sendTestPush(): Promise<Result> {
  const me = await getCurrentMember();
  if (!isPushConfigured()) return { error: "Notifications aren't set up on the server yet." };
  const supabase = await createClient();
  const { data } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("member_id", me.id);
  const sent = await sendPush(supabase, (data ?? []) as PushSub[], {
    title: "RASS-DC reminders are on",
    body: "You'll get a reminder a week before entries close for races you're riding.",
    url: "/races",
    tag: "test",
  });
  return sent > 0 ? { ok: "Test sent. It should pop up in a few seconds." } : { error: "No phone got it. Turn reminders off and on again." };
}
