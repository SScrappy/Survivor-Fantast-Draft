-- Tribe colors + commissioner tools for assigning castaways to tribes.
-- Run this in the Supabase SQL editor after 0003_hall_of_fame.sql.
--
-- `players.tribe` already exists (from 0001). This adds a `tribes` table so
-- each tribe name in a season has a display color, plus two functions that
-- let a league owner edit tribes and assignments from the app. Like
-- set_player_placement, both are gated on "owns a league in this season"
-- and apply to every league drafting that season.

create table tribes (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  name text not null,
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  unique (season, name)
);

alter table tribes enable row level security;

create policy "tribes are viewable by any authenticated user"
  on tribes for select
  to authenticated
  using (true);

-- Create a tribe or change its color.
create function upsert_tribe(p_season text, p_name text, p_color text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from leagues where leagues.season = p_season and leagues.owner_id = auth.uid()
  ) then
    raise exception 'Only an owner of a league in this season can edit tribes.';
  end if;

  if coalesce(trim(p_name), '') = '' then
    raise exception 'Tribe name is required.';
  end if;

  insert into tribes (season, name, color)
  values (p_season, trim(p_name), p_color)
  on conflict (season, name) do update set color = excluded.color;
end;
$$;

grant execute on function upsert_tribe(text, text, text) to authenticated;

-- Remove a tribe; castaways on it go back to "no tribe".
create function delete_tribe(p_tribe_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season text;
  v_name text;
begin
  select season, name into v_season, v_name from tribes where id = p_tribe_id;
  if v_season is null then
    raise exception 'Tribe not found.';
  end if;

  if not exists (
    select 1 from leagues where leagues.season = v_season and leagues.owner_id = auth.uid()
  ) then
    raise exception 'Only an owner of a league in this season can edit tribes.';
  end if;

  update players set tribe = null where season = v_season and tribe = v_name;
  delete from tribes where id = p_tribe_id;
end;
$$;

grant execute on function delete_tribe(uuid) to authenticated;

-- Put a castaway on a tribe (or null for none). Use this again after a
-- swap or the merge.
create function set_player_tribe(p_player_id uuid, p_tribe text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season text;
begin
  select season into v_season from players where id = p_player_id;
  if v_season is null then
    raise exception 'Player not found.';
  end if;

  if not exists (
    select 1 from leagues where leagues.season = v_season and leagues.owner_id = auth.uid()
  ) then
    raise exception 'Only an owner of a league in this season can set tribes.';
  end if;

  update players set tribe = nullif(trim(p_tribe), '') where id = p_player_id;
end;
$$;

grant execute on function set_player_tribe(uuid, text) to authenticated;
