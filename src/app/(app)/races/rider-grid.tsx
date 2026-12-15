"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import type { Rider } from "@/lib/race-stats";
import { setRider } from "./actions";

type GridRace = { id: string; name: string; date: string; riderIds: string[] };

/**
 * Admins: riders down the side, races across the top, a tick for each race a
 * rider took part in. Every tick saves on its own.
 */
export function RiderGrid({ riders, races }: { riders: Rider[]; races: GridRace[] }) {
  const [error, setError] = useState("");
  return (
    <div>
      <div className="relative -mx-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Who rode which race">
        <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 border-b border-peloton-200 bg-paper py-2 pr-4 pl-5 text-left align-bottom font-semibold">
                Rider
              </th>
              {races.map((r) => (
                <th key={r.id} scope="col" className="w-28 max-w-28 border-b border-peloton-200 px-2 py-2 align-bottom font-medium">
                  <Link href={`/races/${r.id}`} className="line-clamp-2 text-peloton-800 hover:underline">
                    {r.name}
                  </Link>
                  <span className="mt-0.5 block text-xs font-normal text-slate-500">{r.date}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {riders.map((m) => (
              <tr key={m.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 max-w-40 truncate border-b border-peloton-100 bg-paper py-1 pr-4 pl-5 text-left font-medium"
                >
                  {m.name}
                </th>
                {races.map((r) => (
                  <td key={r.id} className="border-b border-peloton-100 text-center">
                    <RiderTick
                      raceId={r.id}
                      memberId={m.id}
                      rode={r.riderIds.includes(m.id)}
                      label={`${m.name}, ${r.name}`}
                      onError={setError}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function RiderTick({
  raceId,
  memberId,
  rode,
  label,
  onError,
}: {
  raceId: string;
  memberId: string;
  rode: boolean;
  label: string;
  onError: (message: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [checked, setChecked] = useOptimistic(rode);

  return (
    <label className="inline-grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-peloton-50">
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        aria-label={label}
        onChange={(e) => {
          const next = e.target.checked;
          startTransition(async () => {
            setChecked(next);
            try {
              const { error } = await setRider(raceId, memberId, next);
              onError(error ? `${label}: not saved. ${error}` : "");
            } catch {
              onError(`${label}: not saved. Check your connection and try again.`);
            }
          });
        }}
        className="size-5 cursor-pointer accent-peloton-700 disabled:opacity-60"
      />
    </label>
  );
}
