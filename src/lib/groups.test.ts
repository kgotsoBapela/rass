import { test } from "node:test";
import assert from "node:assert/strict";
import { combineStatus, groupKind, isKitGroup, missingPlannedGroups, openCycles, pctOf, poolShare, shareOf } from "./groups.ts";

test("missingPlannedGroups matches cycle names loosely", () => {
  assert.deepEqual(missingPlannedGroups(["Team entry 2027"]).map((g) => g.key), ["food", "kit", "stay"]);
  assert.deepEqual(missingPlannedGroups(["Race tickets", "FOOD", "Kit order", "Accommodation"]).map((g) => g.key), []);
  assert.deepEqual(missingPlannedGroups(["Kitchen"]).map((g) => g.key), ["entry", "food", "kit", "stay"]);
  assert.equal(missingPlannedGroups([]).length, 4);
});

test("pctOf rounds down and stays within 0..100", () => {
  assert.equal(pctOf(0, 0), 0);
  assert.equal(pctOf(9996, 10000), 99.9);
  assert.equal(pctOf(15000, 10000), 100);
  assert.equal(pctOf(-500, 10000), 0);
  assert.equal(pctOf(3333, 10000), 33.3);
});

test("openCycles keeps cycles not yet ended, else the latest one", () => {
  const c = (name: string, starts_on: string, ends_on: string) => ({ name, starts_on, ends_on });
  const cycles = [c("Kit", "2027-02-01", "2027-06-30"), c("Old", "2025-01-01", "2025-12-31"), c("Entry", "2026-11-01", "2027-03-31")];
  assert.deepEqual(openCycles(cycles, "2026-12-07").map((x) => x.name), ["Entry", "Kit"]);
  assert.deepEqual(openCycles(cycles, "2027-07-01").map((x) => x.name), ["Kit"]);
  assert.deepEqual(openCycles([], "2026-12-07"), []);
});

test("combineStatus: behind anywhere wins, no target is ignored", () => {
  assert.equal(combineStatus([]), "no_target");
  assert.equal(combineStatus(["no_target", "no_target"]), "no_target");
  assert.equal(combineStatus(["complete", "behind"]), "behind");
  assert.equal(combineStatus(["complete", "no_target"]), "complete");
  assert.equal(combineStatus(["complete", "on_track"]), "on_track");
  assert.equal(combineStatus(["paused", "complete"]), "paused");
});

test("isKitGroup finds the team kit cycle", () => {
  assert.equal(isKitGroup("Team kit"), true);
  assert.equal(isKitGroup("KIT 2027"), true);
  assert.equal(isKitGroup("Kitchen"), false);
});

test("poolShare splits kept money into pool and spent, adding to 100", () => {
  assert.deepEqual(poolShare(0, 0), { poolPct: 0, spentPct: 0, base: 0 });
  assert.deepEqual(poolShare(8600, 1400), { poolPct: 86, spentPct: 14, base: 10000 });
  assert.deepEqual(poolShare(2000, 1000), { poolPct: 66.6, spentPct: 33.4, base: 3000 });
  assert.deepEqual(poolShare(-500, 1000), { poolPct: 0, spentPct: 100, base: 1000 });
});

test("shareOf gives one-decimal percentages", () => {
  assert.equal(shareOf(320, 10000), 3.2);
  assert.equal(shareOf(1, 0), 0);
  assert.equal(shareOf(-500, 10000), -5);
});

test("groupKind picks the artwork for each group", () => {
  assert.equal(groupKind("Team entry"), "entry");
  assert.equal(groupKind("Double Century tickets"), "entry");
  assert.equal(groupKind("Food"), "food");
  assert.equal(groupKind("Team kit"), "kit");
  assert.equal(groupKind("Accommodation"), "stay");
  assert.equal(groupKind("Accomodation Durban"), "stay");
  assert.equal(groupKind("Water bottles"), null);
});
