import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TribeChip from "@/components/TribeChip";
import Avatar from "@/components/Avatar";
import StandingsChart, { type ChartSeries } from "@/components/StandingsChart";
import { latestEpisode, standingsAt, type ScoredPick } from "@/lib/standings";
import { colorFor, tribeColorMap } from "@/lib/tribes";

export default async function RostersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: league } = await supabase.from("leagues").select("*").eq("id", id).single();
  if (!league) notFound();

  const { data: rosterRows } = await supabase.from("rosters").select("*").eq("league_id", id);

  const byMember = new Map<
    string,
    { displayName: string; totalPoints: number; picks: NonNullable<typeof rosterRows> }
  >();
  for (const row of rosterRows ?? []) {
    if (!byMember.has(row.profile_id)) {
      byMember.set(row.profile_id, { displayName: row.display_name, totalPoints: 0, picks: [] });
    }
    const group = byMember.get(row.profile_id)!;
    group.picks.push(row);
    group.totalPoints += row.points;
  }

  const standings = [...byMember.values()].sort((a, b) => b.totalPoints - a.totalPoints);

  const isOwner = league.owner_id === user?.id;
  const { data: tribes } = await supabase
    .from("tribes")
    .select("name, color")
    .eq("season", league.season);
  const colors = tribeColorMap(tribes);

  // Standings chart: cumulative points after each episode, one line per member
  // (colored in draft order so colors never shuffle with the standings).
  const [{ data: seasonPlayers }, { data: memberRows }] = await Promise.all([
    supabase.from("players").select("id, eliminated_episode").eq("season", league.season),
    supabase.from("league_members").select("profile_id, draft_position").eq("league_id", id),
  ]);
  const episodeOf = new Map((seasonPlayers ?? []).map((p) => [p.id, p.eliminated_episode]));
  const lastEp = latestEpisode(episodeOf);
  const scored = (rosterRows ?? []) as ScoredPick[];
  const order = new Map((memberRows ?? []).map((m) => [m.profile_id, m.draft_position ?? 99]));
  const perEpisode = Array.from({ length: lastEp + 1 }, (_, ep) =>
    new Map(standingsAt(scored, episodeOf, ep).map((s) => [s.profileId, s.points]))
  );
  const chartSeries: ChartSeries[] = standingsAt(scored, episodeOf)
    .sort((a, b) => (order.get(a.profileId) ?? 99) - (order.get(b.profileId) ?? 99))
    .map((s) => ({
      profileId: s.profileId,
      name: s.name,
      points: perEpisode.map((m) => m.get(s.profileId) ?? 0),
    }));
  const undatedBoots = (seasonPlayers ?? []).some((p) => p.eliminated_episode === null) &&
    scored.some((p) => p.placement !== null && episodeOf.get(p.player_id) === null);

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/leagues/${league.id}`} className="text-sm text-stone-500">
            ← {league.name}
          </Link>
          <h1 className="text-2xl font-bold mt-1">Rosters</h1>
          <p className="text-stone-600 text-sm">{league.season}</p>
        </div>
        {isOwner && (
          <Link
            href={`/leagues/${league.id}/manage`}
            className="shrink-0 bg-orange-600 text-white rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-orange-700"
          >
            Enter points
          </Link>
        )}
      </div>

      {standings.length === 0 ? (
        <p className="text-stone-600">No picks have been made yet.</p>
      ) : (
        <div>
          <h2 className="font-semibold mb-2">Standings</h2>
          <ol className="border border-stone-200 rounded-lg bg-white divide-y divide-stone-200 max-w-md">
            {standings.map((group, i) => (
              <li key={group.displayName} className="flex items-center justify-between px-4 py-2.5">
                <span>
                  <span className="text-stone-400 mr-2">#{i + 1}</span>
                  {group.displayName}
                </span>
                <span className="font-semibold">{group.totalPoints} pts</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {lastEp > 0 && chartSeries.length > 0 && user && (
        <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2">
          <h2 className="font-semibold">Points by episode</h2>
          <StandingsChart series={chartSeries} currentUserId={user.id} />
          {undatedBoots && (
            <p className="text-xs text-stone-500">
              Some boots don&apos;t have an episode yet, so they count from the start.
              {isOwner && " Set them on the Points tab."}
            </p>
          )}
        </div>
      )}

      {standings.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {standings.map((group) => (
            <div key={group.displayName} className="border border-stone-200 rounded-lg bg-white p-4">
              <h2 className="font-semibold mb-2">{group.displayName}</h2>
              <ul className="space-y-1">
                {group.picks
                  .sort((a, b) => a.pick_number - b.pick_number)
                  .map((pick) => {
                    const color = colorFor(pick.tribe, colors);
                    return (
                      <li
                        key={pick.player_id}
                        className="text-sm flex items-center justify-between gap-2 py-1 pl-2.5"
                        style={{ boxShadow: `inset 3px 0 0 ${color ?? "transparent"}` }}
                      >
                        <span className={`flex items-center gap-2 min-w-0 ${pick.placement ? "text-stone-400 line-through" : ""}`}>
                          <Avatar
                            name={pick.player_name}
                            photoUrl={pick.photo_url}
                            color={color}
                            size={28}
                            out={!!pick.placement}
                          />
                          <span className="truncate">{pick.player_name}</span>
                          {pick.tribe && color && !pick.placement && (
                            <TribeChip name={pick.tribe} color={color} />
                          )}
                        </span>
                        <span className="text-stone-500 shrink-0">
                          {pick.placement ? `${pick.points} pts` : "in game"}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
