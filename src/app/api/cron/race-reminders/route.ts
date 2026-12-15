import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { formatDate } from "@/components/format";
import { todayInSA } from "@/lib/progress";
import { isPushConfigured, sendPush, type PushSub } from "@/lib/push";
import { REMIND_DAYS_BEFORE_CLOSE, remindersDue, whenText } from "@/lib/race-stats";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Daily job (see vercel.json): reminds every rider ticked for a race whose
 * entries close within a week. Each rider is reminded once per race; riders
 * ticked later in that week are reminded on the next run.
 *
 * Vercel calls this with "Authorization: Bearer <CRON_SECRET>". Anyone else
 * gets a 401, so the route can sit outside the sign-in check.
 */
function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  if (!isPushConfigured()) return NextResponse.json({ error: "Push keys are not set" }, { status: 500 });

  const supabase = createAdminClient();
  const today = todayInSA();
  const { data: rows, error } = await supabase
    .from("races")
    .select("id, name, entries_close_on, race_entries(member_id)")
    .gte("entries_close_on", today)
    .lte("entries_close_on", addDays(today, REMIND_DAYS_BEFORE_CLOSE));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const races = (rows ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    entries_close_on: r.entries_close_on as string,
    riderIds: (r.race_entries as { member_id: string }[]).map((e) => e.member_id),
  }));
  const raceIds = races.map((r) => r.id);
  const memberIds = [...new Set(races.flatMap((r) => r.riderIds))];
  if (memberIds.length === 0) return NextResponse.json({ reminded: 0 });

  const [{ data: sentRows }, { data: subRows }] = await Promise.all([
    supabase.from("race_reminders_sent").select("race_id, member_id").in("race_id", raceIds),
    supabase.from("push_subscriptions").select("id, member_id, endpoint, p256dh, auth").in("member_id", memberIds),
  ]);
  const sent = new Set((sentRows ?? []).map((s) => `${s.race_id}:${s.member_id}`));
  const subsBy = new Map<string, PushSub[]>();
  for (const s of subRows ?? []) subsBy.set(s.member_id, [...(subsBy.get(s.member_id) ?? []), s as PushSub]);

  let reminded = 0;
  for (const memberId of memberIds) {
    const subs = subsBy.get(memberId);
    if (!subs?.length) continue;
    for (const race of remindersDue(races, memberId, today)) {
      if (sent.has(`${race.id}:${memberId}`)) continue;
      const delivered = await sendPush(supabase, subs, {
        title: `Entries close ${whenText(race.daysLeft)}`,
        body: `${race.name}: entries close on ${formatDate(race.entries_close_on)}. Make sure you've entered.`,
        url: `/races/${race.id}`,
        tag: `close-${race.id}`,
      });
      if (delivered > 0) {
        await supabase.from("race_reminders_sent").insert({ race_id: race.id, member_id: memberId });
        reminded++;
      }
    }
  }
  return NextResponse.json({ reminded });
}
