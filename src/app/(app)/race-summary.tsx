import Link from "next/link";
import { Leaderboard, PointsRules, RaceCard, RaceRanking } from "@/components/race-views";
import { PushToggle } from "@/components/push-toggle";
import { Card } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { todayInSA } from "@/lib/progress";
import { MIN_RACES_TO_QUALIFY, rankRiders, remindersDue, seasonRaces, seasonStandings, splitRaces, whenText } from "@/lib/race-stats";
import { formatDate } from "@/components/format";
import { listRaces, listRiders } from "@/lib/races";

/**
 * Home page: the next race, this year's points leaderboard with team
 * eligibility, and races ridden per rider. Same view for admins and riders.
 */
export async function RaceSummary() {
  const me = await getCurrentMember();
  const [races, riders] = await Promise.all([listRaces(), listRiders()]);
  if (races === null) return null; // races tables not set up yet; the Races page explains it to admins

  const today = todayInSA();
  const year = today.slice(0, 4);
  const { upcoming } = splitRaces(races, today);
  const standings = seasonStandings(riders, races, today);
  const ranked = rankRiders(riders, seasonRaces(races, today), today);
  const anyRidden = ranked.some((r) => r.races > 0);
  const eligible = standings.filter((r) => r.eligible).length;
  const due = remindersDue(upcoming, me.id, today);

  return (
    <section aria-labelledby="races-heading" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="races-heading" className="font-display text-xl font-extrabold">
          Riders and races
        </h2>
        <Link
          href="/races"
          className="rounded text-sm font-medium text-peloton-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700"
        >
          See all races
        </Link>
      </div>
      <PushToggle compact />
      {due.length > 0 && (
        <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Don&apos;t forget to enter</p>
          <ul className="mt-1 space-y-1">
            {due.map((r) => (
              <li key={r.id}>
                <Link href={`/races/${r.id}`} className="font-medium underline underline-offset-2 hover:no-underline">
                  {r.name}
                </Link>
                : entries close {whenText(r.daysLeft)} ({formatDate(r.entries_close_on!)}).
              </li>
            ))}
          </ul>
        </div>
      )}
      {upcoming[0] && (
        <ul aria-label="Next race">
          <RaceCard race={upcoming[0]} past={false} today={today} wide />
        </ul>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-base font-semibold">{year} leaderboard</h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {eligible} of {standings.length} riders eligible for the team
          </span>
        </div>
        <PointsRules year={year} />
        {anyRidden ? (
          <Leaderboard standings={standings} meId={me.id} />
        ) : (
          <p className="text-sm text-slate-600">
            No races ridden in {year} yet. Ride {MIN_RACES_TO_QUALIFY} to qualify for the team.
          </p>
        )}
      </Card>

      {anyRidden && (
        <Card>
          <h3 className="mb-3 text-base font-semibold">Races ridden in {year}</h3>
          <RaceRanking ranked={ranked} meId={me.id} />
        </Card>
      )}
    </section>
  );
}
