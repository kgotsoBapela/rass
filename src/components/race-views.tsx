import Image from "next/image";
import Link from "next/link";
import { formatRand } from "@/lib/money";
import { formatDate } from "@/components/format";
import { daysBetween, KM_PER_BONUS_POINT, MIN_RACES_TO_QUALIFY, POINTS_PER_RACE, racePoints, type RankedRider, type Standing } from "@/lib/race-stats";
import type { Race } from "@/lib/races";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700";

export function costLabel(cents: number | null) {
  if (cents === null) return "Cost to be confirmed";
  return cents === 0 ? "Free entry" : `${formatRand(cents)} per rider`;
}

/** When entries close, for a race still to come. Amber once it's within the reminder week. */
export function EntriesClose({ closeOn, today }: { closeOn: string | null; today: string }) {
  if (!closeOn) return null;
  const days = daysBetween(today, closeOn);
  if (days < 0) return <p className="text-sm font-medium text-slate-500">Entries closed</p>;
  const soon = days <= 7;
  return (
    <p className={`text-sm tabular-nums ${soon ? "font-semibold text-amber-800" : "text-slate-600"}`}>
      Entries close {days === 0 ? "today" : days === 1 ? "tomorrow" : formatDate(closeOn)}
      {soon && days > 1 && ` (${days} days)`}
    </p>
  );
}

export function distanceAndPoints(km: number | null) {
  const pts = `${racePoints(km)} points per rider`;
  return km ? `${km.toLocaleString("en-ZA")} km · ${pts}` : pts;
}

function riderCount(n: number, past: boolean) {
  if (n === 0) return past ? "No riders recorded" : "No riders yet";
  return `${n} rider${n === 1 ? "" : "s"} ${past ? "rode" : "in"}`;
}

/** The date as it sits on a wall calendar: month on top, day underneath. */
function DateTile({ iso }: { iso: string }) {
  const d = new Date(`${iso}T00:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-ZA", { timeZone: "UTC", ...o }).format(d);
  return (
    <time dateTime={iso} className="w-14 shrink-0 overflow-hidden rounded-xl bg-paper text-center text-ink ring-1 ring-peloton-200">
      <span className="block bg-ink py-0.5 text-xs font-semibold text-paper">{part({ month: "short" })}</span>
      <span className="font-display block text-2xl leading-8 font-extrabold tabular-nums">{part({ day: "numeric" })}</span>
      <span className="block pb-1 text-xs leading-3 text-slate-500 tabular-nums">{part({ year: "numeric" })}</span>
    </time>
  );
}

/** One race on the calendar. `wide` puts the picture beside the details on larger screens. */
export function RaceCard({ race, past, today, wide = false }: { race: Race; past: boolean; today: string; wide?: boolean }) {
  const cover = race.photos.find((p) => p.url)?.url;
  return (
    <li className={`flex flex-col overflow-hidden rounded-2xl border border-peloton-100 bg-paper ${wide ? "sm:flex-row" : ""}`}>
      {cover && (
        <Link href={`/races/${race.id}`} tabIndex={-1} aria-hidden="true" className={`relative block aspect-video bg-peloton-100 ${wide ? "sm:w-2/5 sm:shrink-0" : ""}`}>
          <Image src={cover} alt="" fill unoptimized className="object-cover" />
        </Link>
      )}
      <div className="flex flex-1 items-start gap-3 p-4">
        <DateTile iso={race.race_on} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">
            <Link href={`/races/${race.id}`} className={`rounded hover:underline ${FOCUS}`}>
              {race.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-sm text-slate-600 tabular-nums">{costLabel(race.cost_cents)}</p>
          <p className="text-sm text-slate-600 tabular-nums">{distanceAndPoints(race.distance_km)}</p>
          {!past && <EntriesClose closeOn={race.entries_close_on} today={today} />}
          <p className="text-sm text-slate-600">{riderCount(race.riderIds.length, past)}</p>
          {race.link && !past && <RaceLink href={race.link} />}
        </div>
      </div>
    </li>
  );
}

export function RaceLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-1 inline-flex min-h-8 items-center rounded text-sm font-medium text-peloton-800 underline underline-offset-2 hover:no-underline ${FOCUS}`}
    >
      Race website
    </a>
  );
}

/** Races ridden per rider, most to fewest. One bar each on a shared scale. */
export function RaceRanking({ ranked, meId }: { ranked: RankedRider[]; meId: string }) {
  const max = Math.max(1, ...ranked.map((r) => r.races));
  return (
    <ol className="space-y-1">
      {ranked.map((r) => {
        const me = r.id === meId;
        return (
          <li
            key={r.id}
            className={`grid grid-cols-[1.5rem_minmax(0,7.5rem)_minmax(0,1fr)] items-center gap-x-3 rounded-lg px-2 py-1.5 text-sm sm:grid-cols-[1.5rem_minmax(0,11rem)_minmax(0,1fr)] ${me ? "bg-peloton-100" : ""}`}
          >
            <span className="text-right text-slate-500 tabular-nums">
              <span className="sr-only">Rank </span>
              {r.rank}
            </span>
            <span className={`truncate ${me ? "font-semibold" : ""}`} title={r.name}>
              {me ? "You" : r.name}
            </span>
            <span className="flex items-center gap-2">
              {r.races > 0 && (
                <span
                  aria-hidden="true"
                  className="h-3.5 rounded-r bg-peloton-500"
                  style={{ width: `calc((100% - 2rem) * ${r.races / max})` }}
                />
              )}
              <span className={`tabular-nums ${r.races > 0 ? "font-semibold" : "text-slate-500"}`}>
                {r.races}
                <span className="sr-only"> {r.races === 1 ? "race" : "races"}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** How points and team eligibility work, shown above the leaderboard. */
export function PointsRules({ year }: { year: string }) {
  return (
    <div className="rounded-xl bg-fog p-4 text-sm text-slate-700">
      <p className="font-semibold text-ink">How points work</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        <li>
          Every race you ride earns <strong>{POINTS_PER_RACE} points</strong>, plus <strong>1 point for every {KM_PER_BONUS_POINT} km</strong>{" "}
          of the race. A 100 km race is worth {racePoints(100)} points; the 202 km Double Century is worth {racePoints(202)}.
        </li>
        <li>Only races ridden in {year} count, from race day. The board starts again in January.</li>
        <li>
          To race the Double Century with the team in November, you need to ride at least{" "}
          <strong>{MIN_RACES_TO_QUALIFY} races</strong> in {year}.
        </li>
      </ul>
    </div>
  );
}

/** This year's points table: rank, rider, races, points and whether they qualify for the team. */
export function Leaderboard({ standings, meId }: { standings: Standing[]; meId: string }) {
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-peloton-200 text-left text-xs text-slate-500">
            <th scope="col" className="w-8 py-2 pr-2 text-right font-medium">#</th>
            <th scope="col" className="py-2 pr-2 font-medium">Rider</th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">Races</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">Points</th>
            <th scope="col" className="py-2 font-medium">Team</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((r) => {
            const me = r.id === meId;
            return (
              <tr key={r.id} className={`border-b border-peloton-100 last:border-0 ${me ? "bg-peloton-100" : ""}`}>
                <td className="py-2 pr-2 text-right text-slate-500 tabular-nums">{r.rank}</td>
                <th scope="row" className={`max-w-24 truncate py-2 pr-2 text-left sm:max-w-none ${me ? "font-semibold" : "font-normal"}`} title={r.name}>
                  {me ? "You" : r.name}
                </th>
                <td className="py-2 pr-2 text-right tabular-nums">{r.races}</td>
                <td className="font-display py-2 pr-3 text-right text-base font-bold tabular-nums">{r.points}</td>
                <td className="py-2">
                  {r.eligible ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-green-900">
                      <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
                        <path d="M2.5 6.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Eligible
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-900">
                      {r.racesNeeded} more {r.racesNeeded === 1 ? "race" : "races"}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
