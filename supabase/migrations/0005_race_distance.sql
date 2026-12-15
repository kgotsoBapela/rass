-- RASS-DC: race distance, used for the season points. Run once, after 0004_races.sql.
alter table public.races
  add column if not exists distance_km numeric(6, 1) check (distance_km > 0 and distance_km <= 2000);
