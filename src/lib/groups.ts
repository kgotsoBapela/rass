// The home page treats each open cycle as one "group" the riders save towards
// (Team entry, Food, Kit). Pure helpers, unit-tested.

import type { ProgressStatus } from "./progress.ts";

/**
 * The groups the team plans to save for. A cycle counts as one of them
 * when its name matches. Groups not set up yet are shown as placeholders so
 * riders can see what's coming; admins get a link to create them.
 */
export const PLANNED_GROUPS = [
  { key: "entry", label: "Team entry", match: /entry|ticket/i },
  { key: "food", label: "Food", match: /food/i },
  { key: "kit", label: "Team kit", match: /\bkit\b/i },
  { key: "stay", label: "Accommodation", match: /acc?omm?odation|lodging|\bstay\b/i },
] as const;

export function missingPlannedGroups(cycleNames: string[]) {
  return PLANNED_GROUPS.filter((g) => !cycleNames.some((n) => g.match.test(n)));
}

/** Percent paid, 0..100 with one decimal, rounded down so 99.96% never shows as 100%. */
export function pctOf(paidCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((paidCents / targetCents) * 1000) / 10));
}

/**
 * Cycles still open today (not yet ended), oldest start first. If every cycle
 * has ended, the most recent one, so the home page is never empty.
 */
export function openCycles<T extends { starts_on: string; ends_on: string; name: string }>(cycles: T[], today: string): T[] {
  const open = cycles
    .filter((c) => c.ends_on >= today)
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on) || a.name.localeCompare(b.name));
  if (open.length > 0) return open;
  const latest = [...cycles].sort((a, b) => b.ends_on.localeCompare(a.ends_on))[0];
  return latest ? [latest] : [];
}

/** One status for a rider across several groups: behind anywhere wins. */
export function combineStatus(statuses: ProgressStatus[]): ProgressStatus {
  const set = statuses.filter((s) => s !== "no_target");
  if (set.length === 0) return "no_target";
  if (set.includes("behind")) return "behind";
  if (set.includes("paused")) return "paused";
  if (set.every((s) => s === "complete")) return "complete";
  return "on_track";
}

/** True for the group that shows the jersey (any cycle with "kit" in its name). */
export const isKitGroup = (name: string) => /\bkit\b/i.test(name);

/**
 * What members see instead of rand amounts for the pool. The base is the money
 * the team has kept: what's in the pool now plus everything spent (refunds to
 * leavers are left out, as members can't see them). Pool + spent = 100%.
 */
export function poolShare(poolCents: number, spentCents: number) {
  const base = Math.max(poolCents, 0) + Math.max(spentCents, 0);
  if (base <= 0) return { poolPct: 0, spentPct: 0, base: 0 };
  const poolPct = pctOf(Math.max(poolCents, 0), base);
  return { poolPct, spentPct: Math.round((100 - poolPct) * 10) / 10, base };
}

/** An amount as a percentage of a base, one decimal, for members' views. */
export function shareOf(cents: number, baseCents: number): number {
  if (baseCents <= 0) return 0;
  return Math.round((cents / baseCents) * 1000) / 10;
}

export type GroupKey = (typeof PLANNED_GROUPS)[number]["key"];

/** Which planned group a cycle is, by its name, so it gets that group's artwork. */
export function groupKind(name: string): GroupKey | null {
  return PLANNED_GROUPS.find((g) => g.match.test(name))?.key ?? null;
}
