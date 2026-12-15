import type { Metadata } from "next";
import { Suspense } from "react";
import { RaceCard } from "@/components/race-views";
import { formatDate } from "@/components/format";
import { PushToggle } from "@/components/push-toggle";
import { Card } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { todayInSA } from "@/lib/progress";
import { splitRaces } from "@/lib/race-stats";
import { listRaces, listRiders } from "@/lib/races";
import { RaceForm } from "./race-form";
import { RiderGrid } from "./rider-grid";

export const metadata: Metadata = { title: "Races" };

export default function RacesPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Races</h1>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <Races />
      </Suspense>
    </div>
  );
}

async function Races() {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const [races, riders] = await Promise.all([listRaces(), isAdmin ? listRiders() : Promise.resolve([])]);

  if (races === null) {
    return (
      <Card className="text-sm text-slate-600">
        {isAdmin
          ? "Races can't be loaded. If this is the first time, run supabase/migrations/0004_races.sql in the Supabase SQL editor."
          : "Races can't be loaded right now. Please try again later."}
      </Card>
    );
  }
  const today = todayInSA();
  const { upcoming, past } = splitRaces(races, today);

  return (
    <>
      <PushToggle />
      {isAdmin && (
        <Card>
          <details open={races.length === 0}>
            <summary className="cursor-pointer rounded font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700">
              Add a race
            </summary>
            <div className="mt-4">
              <RaceForm />
            </div>
          </details>
        </Card>
      )}

      <section aria-labelledby="upcoming" className="space-y-3">
        <h2 id="upcoming" className="font-display text-xl font-extrabold">
          Coming up
        </h2>
        {upcoming.length === 0 ? (
          <Card className="text-sm text-slate-600">No races on the calendar yet.</Card>
        ) : (
          <ul className="grid items-start gap-3 sm:grid-cols-2">
            {upcoming.map((r) => (
              <RaceCard key={r.id} race={r} past={false} today={today} />
            ))}
          </ul>
        )}
      </section>

      {isAdmin && races.length > 0 && (
        <Card>
          <h2 className="text-base font-semibold">Who rode which race</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">
            Tick each rider who took part. Ticks save straight away, and a race counts in the ranking from race day.
          </p>
          <RiderGrid
            riders={riders}
            races={races.map((r) => ({ id: r.id, name: r.name, date: formatDate(r.race_on), riderIds: r.riderIds }))}
          />
        </Card>
      )}

      {past.length > 0 && (
        <section aria-labelledby="past" className="space-y-3">
          <h2 id="past" className="font-display text-xl font-extrabold">
            Past races
          </h2>
          <ul className="grid items-start gap-3 sm:grid-cols-2">
            {past.map((r) => (
              <RaceCard key={r.id} race={r} past today={today} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
