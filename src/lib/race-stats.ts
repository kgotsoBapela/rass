// Pure helpers for the races calendar and ranking, unit-tested.

export type Rider = { id: string; name: string };
export type RaceLike = { race_on: string; riderIds: string[] };
export type RankedRider = Rider & { races: number; rank: number };

/**
 * Riders from most races ridden to fewest. Only races up to and including
 * today count, so signing up for a future race doesn't move anyone up. Riders
 * on the same number share a rank (1, 2, 2, 4) and are listed by name.
 */
export function rankRiders(riders: Rider[], races: RaceLike[], today: string): RankedRider[] {
  const count = new Map<string, number>();
  for (const race of races) {
    if (race.race_on > today) continue;
    for (const id of new Set(race.riderIds)) count.set(id, (count.get(id) ?? 0) + 1);
  }
  const sorted = riders
    .map((r) => ({ ...r, races: count.get(r.id) ?? 0 }))
    .sort((a, b) => b.races - a.races || a.name.localeCompare(b.name));
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((o) => o.races === r.races) + 1 }));
}

/** Races still to come (today included, soonest first) and past ones (latest first). */
export function splitRaces<T extends { race_on: string }>(races: T[], today: string) {
  return {
    upcoming: races.filter((r) => r.race_on >= today).sort((a, b) => a.race_on.localeCompare(b.race_on)),
    past: races.filter((r) => r.race_on < today).sort((a, b) => b.race_on.localeCompare(a.race_on)),
  };
}

/**
 * Clean up a pasted race link. Adds https:// when it's missing; returns null
 * for anything that isn't a web address (so no javascript: links).
 */
export function cleanLink(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(s) ? s : `https://${s}`);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Season points and team eligibility
// ---------------------------------------------------------------------------

/** Points for taking part in any race. */
export const POINTS_PER_RACE = 10;
/** Plus one bonus point for every this-many km of the race. */
export const KM_PER_BONUS_POINT = 10;
/** Races a rider must finish in the year to race the Double Century with the team. */
export const MIN_RACES_TO_QUALIFY = 2;

/** Points one rider earns for one race: 10, plus 1 per full 10 km. A 202 km race is worth 30. */
export function racePoints(distanceKm: number | null | undefined): number {
  const bonus = distanceKm && distanceKm > 0 ? Math.floor(distanceKm / KM_PER_BONUS_POINT) : 0;
  return POINTS_PER_RACE + bonus;
}

export type Standing = RankedRider & { points: number; eligible: boolean; racesNeeded: number };

/** The races of today's calendar year that have been ridden (race day up to today). */
export function seasonRaces<T extends { race_on: string }>(races: T[], today: string): T[] {
  const year = today.slice(0, 4);
  return races.filter((r) => r.race_on.startsWith(year) && r.race_on <= today);
}

/**
 * This year's leaderboard: most points first, then most races, then by name.
 * Riders level on points and races share a rank. A rider is eligible for the
 * team once they have ridden MIN_RACES_TO_QUALIFY races this year.
 */
export function seasonStandings(
  riders: Rider[],
  races: (RaceLike & { distance_km?: number | null })[],
  today: string,
): Standing[] {
  const raced = new Map<string, number>();
  const points = new Map<string, number>();
  for (const race of seasonRaces(races, today)) {
    const p = racePoints(race.distance_km);
    for (const id of new Set(race.riderIds)) {
      raced.set(id, (raced.get(id) ?? 0) + 1);
      points.set(id, (points.get(id) ?? 0) + p);
    }
  }
  const sorted = riders
    .map((r) => {
      const n = raced.get(r.id) ?? 0;
      return {
        ...r,
        races: n,
        points: points.get(r.id) ?? 0,
        eligible: n >= MIN_RACES_TO_QUALIFY,
        racesNeeded: Math.max(0, MIN_RACES_TO_QUALIFY - n),
      };
    })
    .sort((a, b) => b.points - a.points || b.races - a.races || a.name.localeCompare(b.name));
  return sorted.map((r) => ({
    ...r,
    rank: sorted.findIndex((o) => o.points === r.points && o.races === r.races) + 1,
  }));
}

// ---------------------------------------------------------------------------
// Entries closing and reminders
// ---------------------------------------------------------------------------

/** Riders ticked for a race are reminded from this many days before entries close. */
export const REMIND_DAYS_BEFORE_CLOSE = 7;

/** Whole days from one YYYY-MM-DD date to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Races whose entries close within the next week (today included) that this
 * rider is ticked for, soonest first. Drives both the push reminder and the
 * reminder on the home page. A rider ticked late, inside the week, still gets
 * one, and so does anyone the daily job missed.
 */
export function remindersDue<T extends { entries_close_on: string | null; riderIds: string[] }>(
  races: T[],
  memberId: string,
  today: string,
): (T & { daysLeft: number })[] {
  return races
    .filter((r) => r.entries_close_on && r.riderIds.includes(memberId))
    .map((r) => ({ ...r, daysLeft: daysBetween(today, r.entries_close_on!) }))
    .filter((r) => r.daysLeft >= 0 && r.daysLeft <= REMIND_DAYS_BEFORE_CLOSE)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** "today", "tomorrow" or "in 5 days". */
export function whenText(daysLeft: number): string {
  return daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;
}
