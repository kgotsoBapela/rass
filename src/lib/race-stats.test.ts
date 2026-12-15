import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanLink, daysBetween, racePoints, rankRiders, remindersDue, seasonStandings, splitRaces, whenText } from "./race-stats.ts";

const riders = [
  { id: "a", name: "Ayanda" },
  { id: "b", name: "Bongi" },
  { id: "c", name: "Carl" },
  { id: "d", name: "Dineo" },
];

test("rankRiders: most races first, ties share a rank, zero included", () => {
  const races = [
    { race_on: "2026-03-01", riderIds: ["c", "b", "d"] },
    { race_on: "2026-05-01", riderIds: ["c", "b", "gone"] },
    { race_on: "2026-06-01", riderIds: ["c", "c"] },
    { race_on: "2026-06-02", riderIds: ["d"] },
  ];
  assert.deepEqual(
    rankRiders(riders, races, "2026-12-01").map((r) => [r.name, r.races, r.rank]),
    [["Carl", 3, 1], ["Bongi", 2, 2], ["Dineo", 2, 2], ["Ayanda", 0, 4]],
  );
});

test("rankRiders: future races don't count, today's does", () => {
  const races = [
    { race_on: "2026-12-01", riderIds: ["a"] },
    { race_on: "2026-12-02", riderIds: ["b"] },
  ];
  const ranked = rankRiders(riders, races, "2026-12-01");
  assert.equal(ranked[0].name, "Ayanda");
  assert.equal(ranked.find((r) => r.id === "b")!.races, 0);
});

test("splitRaces: today is upcoming; soonest and latest first", () => {
  const races = ["2026-01-01", "2026-12-01", "2027-02-01", "2026-06-01", "2027-01-01"].map((race_on) => ({ race_on }));
  const { upcoming, past } = splitRaces(races, "2026-12-01");
  assert.deepEqual(upcoming.map((r) => r.race_on), ["2026-12-01", "2027-01-01", "2027-02-01"]);
  assert.deepEqual(past.map((r) => r.race_on), ["2026-06-01", "2026-01-01"]);
});

test("cleanLink: web addresses only", () => {
  assert.equal(cleanLink("doublecentury.co.za/enter"), "https://doublecentury.co.za/enter");
  assert.equal(cleanLink(" http://race.co.za "), "http://race.co.za/");
  assert.equal(cleanLink("race.co.za:8080/x"), "https://race.co.za:8080/x");
  assert.equal(cleanLink("javascript:alert(1)"), null);
  assert.equal(cleanLink("not a link"), null);
  assert.equal(cleanLink(""), null);
});

test("racePoints: 10 for riding plus 1 per full 10 km", () => {
  assert.equal(racePoints(null), 10);
  assert.equal(racePoints(9.9), 10);
  assert.equal(racePoints(10), 11);
  assert.equal(racePoints(202), 30);
  assert.equal(racePoints(-5), 10);
});

test("seasonStandings: this year only, points first, eligibility at 2 races", () => {
  const races = [
    { race_on: "2025-11-21", riderIds: ["a", "b"], distance_km: 202 }, // last year: ignored
    { race_on: "2026-03-01", riderIds: ["a", "c"], distance_km: 100 }, // 20 pts
    { race_on: "2026-06-01", riderIds: ["a", "b", "c"], distance_km: null }, // 10 pts
    { race_on: "2026-07-01", riderIds: ["b"], distance_km: 202 }, // 30 pts
    { race_on: "2026-11-21", riderIds: ["d"], distance_km: 202 }, // still to come: ignored
  ];
  const s = seasonStandings(riders, races, "2026-08-01");
  assert.deepEqual(
    s.map((r) => [r.name, r.points, r.races, r.rank, r.eligible, r.racesNeeded]),
    [
      ["Bongi", 40, 2, 1, true, 0],
      ["Ayanda", 30, 2, 2, true, 0],
      ["Carl", 30, 2, 2, true, 0],
      ["Dineo", 0, 0, 4, false, 2],
    ],
  );
});

test("seasonStandings: same points but more races ranks higher", () => {
  const races = [
    { race_on: "2026-02-01", riderIds: ["a"], distance_km: 100 }, // a: 20 pts, 1 race
    { race_on: "2026-03-01", riderIds: ["b"] },
    { race_on: "2026-04-01", riderIds: ["b"] }, // b: 20 pts, 2 races
  ];
  const s = seasonStandings(riders, races, "2026-12-31");
  assert.deepEqual(s.slice(0, 2).map((r) => [r.name, r.rank, r.eligible]), [["Bongi", 1, true], ["Ayanda", 2, false]]);
});

test("daysBetween counts calendar days", () => {
  assert.equal(daysBetween("2026-12-25", "2027-01-01"), 7);
  assert.equal(daysBetween("2026-03-01", "2026-02-28"), -1);
});

test("remindersDue: ticked riders, from 7 days before close up to closing day", () => {
  const mk = (name: string, entries_close_on: string | null, riderIds = ["a"]) => ({ name, entries_close_on, riderIds });
  const races = [
    mk("eight days", "2026-10-09"),
    mk("seven days", "2026-10-08"),
    mk("closes today", "2026-10-01"),
    mk("closed yesterday", "2026-09-30"),
    mk("no date", null),
    mk("not ticked", "2026-10-03", ["b"]),
  ];
  assert.deepEqual(
    remindersDue(races, "a", "2026-10-01").map((r) => [r.name, r.daysLeft]),
    [["closes today", 0], ["seven days", 7]],
  );
  assert.equal(whenText(0), "today");
  assert.equal(whenText(1), "tomorrow");
  assert.equal(whenText(7), "in 7 days");
});
