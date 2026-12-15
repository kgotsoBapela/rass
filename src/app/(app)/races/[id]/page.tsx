import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EntriesClose, RaceLink, costLabel, distanceAndPoints } from "@/components/race-views";
import { formatDate } from "@/components/format";
import { Card } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { todayInSA } from "@/lib/progress";
import { getRace, listRiders } from "@/lib/races";
import { deletePhoto } from "../actions";
import { RaceForm } from "../race-form";
import { RiderGrid } from "../rider-grid";
import { DeleteRace } from "./delete-race";

export const metadata: Metadata = { title: "Race" };

export default function RacePage({ params }: PageProps<"/races/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/races" className="text-sm font-medium text-peloton-800 hover:underline">
        ← All races
      </Link>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <RaceDetail params={params} />
      </Suspense>
    </div>
  );
}

async function RaceDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const { id } = await params;
  const [race, riders] = await Promise.all([getRace(id), listRiders()]);
  if (!race) notFound();

  const today = todayInSA();
  const past = race.race_on < today;
  const rode = riders.filter((r) => race.riderIds.includes(r.id));

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-extrabold">{race.name}</h1>
        <p className="mt-1 text-slate-600 tabular-nums">
          {formatDate(race.race_on)} · {costLabel(race.cost_cents)} · {distanceAndPoints(race.distance_km)}
        </p>
        {!past && <EntriesClose closeOn={race.entries_close_on} today={today} />}
        {race.link && <RaceLink href={race.link} />}
      </div>

      {race.photos.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {race.photos.map((p, i) => (
            <li key={p.id}>
              {p.url && (
                <a href={p.url} target="_blank" rel="noopener" className="relative block aspect-video overflow-hidden rounded-2xl bg-peloton-100">
                  <Image src={p.url} alt={`${race.name}, picture ${i + 1}`} fill unoptimized className="object-cover" />
                </a>
              )}
              {isAdmin && (
                <form action={deletePhoto}>
                  <input type="hidden" name="id" value={p.id} />
                  <button type="submit" className="min-h-10 rounded text-sm font-medium text-red-700 hover:underline">
                    Remove picture {i + 1}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <Card>
        <h2 className="text-base font-semibold">{past ? "Who rode" : "Who's riding"}</h2>
        {isAdmin ? (
          <div className="mt-3">
            <RiderGrid riders={riders} races={[{ id: race.id, name: race.name, date: formatDate(race.race_on), riderIds: race.riderIds }]} />
          </div>
        ) : rode.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No riders recorded yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-peloton-100 text-sm">
            {rode.map((r) => (
              <li key={r.id} className="py-2">
                {r.id === me.id ? `${r.name} (you)` : r.name}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isAdmin && (
        <>
          <Card>
            <h2 className="mb-4 text-base font-semibold">Edit race</h2>
            <RaceForm
              race={{
                id: race.id,
                name: race.name,
                race_on: race.race_on,
                cost: race.cost_cents === null ? "" : String(race.cost_cents / 100),
                distance: race.distance_km === null ? "" : String(race.distance_km),
                entries_close_on: race.entries_close_on ?? "",
                link: race.link ?? "",
              }}
            />
          </Card>
          <DeleteRace id={race.id} name={race.name} />
        </>
      )}
    </>
  );
}
