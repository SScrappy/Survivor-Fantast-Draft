import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TribeChip from "@/components/TribeChip";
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
