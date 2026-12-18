-- Episode tracking, castaway photos, draft clock, commissioner undo, and
-- push notifications for "you're up".
-- Run this in the Supabase SQL editor after 0004_tribes.sql.
-- (If you hit "must be owner of table" errors, run `reset role;` first.)

-- ============================================================================
-- Episode tracking (for "Tonight's results" and the standings chart)
-- ============================================================================
alter table players add column eliminated_episode int check (eliminated_episode > 0);

-- Records a castaway's placement and the episode they went home in.
-- Same authorization as set_player_placement (owner of a league this season).
create function set_player_result(p_player_id uuid, p_placement int, p_episode int)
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
    raise exception 'Only an owner of a league in this season can record results.';
  end if;

  update players
  set placement = p_placement,
      eliminated_episode = case when p_placement is null then null else p_episode end
  where id = p_player_id;
end;
$$;

grant execute on function set_player_result(uuid, int, int) to authenticated;

-- ============================================================================
-- Castaway photos (stored in a public Supabase Storage bucket)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('castaways', 'castaways', true)
on conflict (id) do nothing;

create policy "league owners can upload castaway photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'castaways' and exists (select 1 from leagues where owner_id = auth.uid()));

create policy "league owners can replace castaway photos"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'castaways' and exists (select 1 from leagues where owner_id = auth.uid()));

create policy "league owners can delete castaway photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'castaways' and exists (select 1 from leagues where owner_id = auth.uid()));

create function set_player_photo(p_player_id uuid, p_url text)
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
    raise exception 'Only an owner of a league in this season can change photos.';
  end if;

  update players set photo_url = nullif(p_url, '') where id = p_player_id;
end;
$$;

grant execute on function set_player_photo(uuid, text) to authenticated;

-- ============================================================================
-- Draft clock
-- ============================================================================
-- pick_seconds: null = no timer. turn_started_at: when the current pick's
-- clock started (draft start, each pick, or an undo).
alter table leagues add column pick_seconds int check (pick_seconds between 15 and 86400);
alter table leagues add column turn_started_at timestamptz;

create function start_turn_clock_on_draft_start()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'live' and old.status = 'pending' then
    new.turn_started_at := now();
  end if;
  return new;
end;
$$;

create trigger leagues_start_turn_clock
  before update on leagues
  for each row execute function start_turn_clock_on_draft_start();

-- Restart the clock after every pick. DEFINER because drafters can't update
-- leagues directly (owner-only policy). Also tells realtime subscribers that
-- the turn changed.
create function restart_turn_clock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update leagues set turn_started_at = now() where id = new.league_id;
  return new;
end;
$$;

create trigger picks_restart_turn_clock
  after insert on picks
  for each row execute function restart_turn_clock();

-- ============================================================================
-- Commissioner undo
-- ============================================================================
create function undo_last_pick(p_league_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last_pick uuid;
begin
  if not exists (select 1 from leagues where id = p_league_id and owner_id = auth.uid()) then
    raise exception 'Only the league owner can undo picks.';
  end if;

  select id into v_last_pick from picks
  where league_id = p_league_id
  order by pick_number desc
  limit 1;

  if v_last_pick is null then
    raise exception 'There are no picks to undo.';
  end if;

  delete from picks where id = v_last_pick;

  update leagues
  set status = case when status = 'complete' then 'live' else status end,
      turn_started_at = now()
  where id = p_league_id;
end;
$$;

grant execute on function undo_last_pick(uuid) to authenticated;

-- ============================================================================
-- Push notifications ("you're up")
-- ============================================================================
create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

create policy "users manage their own push subscriptions"
  on push_subscriptions for all
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- Returns the push subscriptions of whoever is on the clock in a live draft,
-- so a league member's pick can notify the next drafter. Only league members
-- can call it, and it only ever returns the on-the-clock drafter's devices.
create function get_on_clock_subscriptions(p_league_id uuid)
returns table (profile_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_league leagues%rowtype;
  v_picks_made int;
  v_round int;
  v_pos_in_round int;
  v_position int;
begin
  if not is_league_member(p_league_id) then
    raise exception 'Not a member of this league.';
  end if;

  select * into v_league from leagues where id = p_league_id;
  if v_league.status <> 'live' then
    return;
  end if;

  select count(*) into v_picks_made from picks where league_id = p_league_id;
  if v_picks_made >= v_league.num_drafters * v_league.num_rounds then
    return;
  end if;

  v_round := (v_picks_made / v_league.num_drafters) + 1;
  v_pos_in_round := (v_picks_made % v_league.num_drafters) + 1;
  v_position := case when v_round % 2 = 1 then v_pos_in_round
                     else v_league.num_drafters - v_pos_in_round + 1 end;

  return query
    select s.profile_id, s.endpoint, s.p256dh, s.auth
    from push_subscriptions s
    join league_members m on m.profile_id = s.profile_id
    where m.league_id = p_league_id and m.draft_position = v_position;
end;
$$;

grant execute on function get_on_clock_subscriptions(uuid) to authenticated;

-- Lets the server drop a subscription the push service says is gone.
create function delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from push_subscriptions where endpoint = p_endpoint;
$$;

grant execute on function delete_push_subscription(text) to authenticated;
