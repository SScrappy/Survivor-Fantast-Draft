-- Survivor 52 cast — TEMPLATE. Fill in once CBS announces the cast
-- (expected early 2027), then run in the Supabase SQL editor.
--
-- 1. Replace the example rows with the real castaways (name, starting tribe, bio).
-- 2. Run it. It's safe to re-run: rows upsert on (name, season).
-- 3. In the app, open a Survivor 52 league → "Points & tribes" → Tribes tab
--    and pick each tribe's color (or uncomment the tribes insert below).
--
-- New leagues will offer "Survivor 52" automatically once this is loaded.

insert into players (name, season, tribe, bio) values
  ('Example Castaway', 'Survivor 52', 'Tribe A', 'Age 30, Hometown, State')
  -- , ('Next Castaway', 'Survivor 52', 'Tribe B', 'Age 28, Hometown, State')
on conflict (name, season) do update
  set tribe = excluded.tribe, bio = excluded.bio;

-- Optional: set tribe colors here instead of in the app.
-- insert into tribes (season, name, color) values
--   ('Survivor 52', 'Tribe A', '#dc2626'),
--   ('Survivor 52', 'Tribe B', '#2563eb'),
--   ('Survivor 52', 'Tribe C', '#ca8a04')
-- on conflict (season, name) do update set color = excluded.color;
