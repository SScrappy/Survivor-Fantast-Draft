import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import HallOfFameForm from "@/components/HallOfFameForm";
import DeleteHallOfFameButton from "@/components/DeleteHallOfFameButton";
import { standingsAt, type ScoredPick } from "@/lib/standings";

function seasonSortKey(season: string): number {
  const match = season.match(/(\d+)(?!.*\d)/);
  return match ? Number(match[1]) : -Infinity;
}

export default async function HallOfFamePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: entries } = await supabase
    .from("hall_of_fame")
    .select("id, season, winner_profile_id, created_at");

  const winnerIds = [...new Set((entries ?? []).map((e) => e.winner_profile_id))];
  const { data: winnerProfiles } = winnerIds.length
    ? await supabase.from("profiles").select("id, display_name").in("id", winnerIds)
    : { data: [] };
  const nameById = new Map((winnerProfiles ?? []).map((p) => [p.id, p.display_name]));

  const sorted = [...(entries ?? [])].sort(
    (a, b) => seasonSortKey(b.season) - seasonSortKey(a.season)
  );

  const { data: ownedLeague } = await supabase
    .from("leagues")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  const isOwner = Boolean(ownedLeague);

  const { data: allProfiles } = isOwner
    ? await supabase.from("profiles").select("id, display_name").order("display_name")
    : { data: null };

  // ---- League history & records (from leagues you're in) ----
  const { data: myLeagues } = await supabase
    .from("leagues")
    .select("id, name, season, num_rounds, status");
  const leagueIds = (myLeagues ?? []).map((l) => l.id);
  const seasons = [...new Set((myLeagues ?? []).map((l) => l.season))];
  const [{ data: rosterRows }, { data: seasonPlayers }] = leagueIds.length
    ? await Promise.all([
        supabase.from("rosters").select("*").in("league_id", leagueIds),
        supabase.from("players").select("id, name, season, placement").in("season", seasons),
      ])
    : [{ data: [] }, { data: [] }];

  const poolSize = new Map<string, number>();
  const topPlacement = new Map<string, number>();
  for (const p of seasonPlayers ?? []) {
    poolSize.set(p.season, (poolSize.get(p.season) ?? 0) + 1);
    if (p.placement) topPlacement.set(p.season, Math.max(topPlacement.get(p.season) ?? 0, p.placement));
  }
  const seasonFinished = (season: string) =>
    !!poolSize.get(season) && topPlacement.get(season) === poolSize.get(season);

  const picksByLeague = new Map<string, ScoredPick[]>();
  for (const r of (rosterRows ?? []) as (ScoredPick & { league_id: string })[]) {
    if (!picksByLeague.has(r.league_id)) picksByLeague.set(r.league_id, []);
    picksByLeague.get(r.league_id)!.push(r);
  }
  const noEpisodes = new Map<string, number | null>();

  const pastLeagues = (myLeagues ?? [])
    .filter((l) => seasonFinished(l.season) && picksByLeague.has(l.id))
    .sort((a, b) => seasonSortKey(b.season) - seasonSortKey(a.season))
    .map((l) => ({ ...l, standings: standingsAt(picksByLeague.get(l.id)!, noEpisodes) }));

  // Records
  const titleCounts = new Map<string, number>();
  for (const e of entries ?? []) titleCounts.set(e.winner_profile_id, (titleCounts.get(e.winner_profile_id) ?? 0) + 1);
  const mostTitles = [...titleCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  let bestSeason: { name: string; points: number; season: string } | null = null;
  let bestLatePick: { member: string; castaway: string; points: number; season: string } | null = null;
  const soleSurvivorPickers = new Map<string, number>();
  const firstBootCurse = new Map<string, number>();
  for (const l of myLeagues ?? []) {
    const picks = picksByLeague.get(l.id);
    if (!picks) continue;
    if (seasonFinished(l.season)) {
      const top = standingsAt(picks, noEpisodes)[0];
      if (top && (!bestSeason || top.points > bestSeason.points)) {
        bestSeason = { name: top.name, points: top.points, season: l.season };
      }
    }
    for (const p of picks) {
      if (p.round === l.num_rounds && p.placement && (!bestLatePick || p.placement > bestLatePick.points)) {
        bestLatePick = { member: p.display_name, castaway: p.player_name, points: p.placement, season: l.season };
      }
      if (p.placement && p.placement === poolSize.get(l.season)) {
        soleSurvivorPickers.set(p.display_name, (soleSurvivorPickers.get(p.display_name) ?? 0) + 1);
      }
      if (p.placement === 1) firstBootCurse.set(p.display_name, (firstBootCurse.get(p.display_name) ?? 0) + 1);
    }
  }
  const topOf = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  const winnerSpotter = topOf(soleSurvivorPickers);
  const cursed = topOf(firstBootCurse);

  const records = [
    mostTitles && {
      icon: "👑",
      label: "Most titles",
      value: nameById.get(mostTitles[0]) ?? "Unknown",
      detail: `${mostTitles[1]} win${mostTitles[1] === 1 ? "" : "s"}`,
    },
    bestSeason && {
      icon: "📈",
      label: "Best season score",
      value: bestSeason.name,
      detail: `${bestSeason.points} pts · ${bestSeason.season}`,
    },
    bestLatePick && {
      icon: "💎",
      label: "Steal of the draft",
      value: bestLatePick.member,
      detail: `${bestLatePick.castaway} in the last round · ${bestLatePick.points} pts · ${bestLatePick.season}`,
    },
    winnerSpotter && {
      icon: "🔮",
      label: "Drafted the Sole Survivor",
      value: winnerSpotter[0],
      detail: `${winnerSpotter[1]} time${winnerSpotter[1] === 1 ? "" : "s"}`,
    },
    cursed && {
      icon: "🪦",
      label: "First-boot curse",
      value: cursed[0],
      detail: `Drafted the first boot ${cursed[1]} time${cursed[1] === 1 ? "" : "s"}`,
    },
  ].filter(Boolean) as { icon: string; label: string; value: string; detail: string }[];

  return (
    <div className="space-y-8 max-w-lg mx-auto">
      <div>
        <h1 className="text-2xl font-bold">🏆 Hall of Fame</h1>
        <p className="text-stone-600 text-sm">Champions, records and past seasons.</p>
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {sorted.length === 0 ? (
        <p className="text-stone-600">No winners recorded yet.</p>
      ) : (
        <ol className="border border-stone-200 rounded-xl bg-white divide-y divide-stone-200">
          {sorted.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between px-4 py-3">
              <span>
                <span className="font-medium">{entry.season}</span>
                <span className="text-stone-500"> — won by </span>
                <span className="font-medium">{nameById.get(entry.winner_profile_id) ?? "Unknown"}</span>
              </span>
              {isOwner && <DeleteHallOfFameButton id={entry.id} />}
            </li>
          ))}
        </ol>
      )}

      {records.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2">Records</h2>
          <ul className="grid gap-2">
            {records.map((r) => (
              <li key={r.label} className="flex items-center gap-3 bg-white border border-stone-200 rounded-xl px-4 py-3">
                <span aria-hidden className="text-2xl">{r.icon}</span>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-widest text-stone-500 font-semibold">{r.label}</div>
                  <div className="font-bold">{r.value}</div>
                  <div className="text-xs text-stone-500">{r.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pastLeagues.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2">Past seasons</h2>
          <ul className="space-y-3">
            {pastLeagues.map((l) => (
              <li key={l.id} className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-stone-950 text-white flex items-baseline justify-between gap-2">
                  <span className="font-semibold truncate">{l.season}</span>
                  <span className="text-xs text-white/60 truncate">{l.name}</span>
                </div>
                <ol className="divide-y divide-stone-100">
                  {l.standings.map((s, i) => (
                    <li key={s.profileId} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <span className="w-6 text-center">{["🥇", "🥈", "🥉"][i] ?? <span className="text-stone-400">#{i + 1}</span>}</span>
                      <span className={`flex-1 truncate ${i === 0 ? "font-bold" : ""}`}>{s.name}</span>
                      <span className="font-semibold tabular-nums">{s.points} pts</span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isOwner && allProfiles && (
        <div>
          <h2 className="font-semibold mb-2">Add a winner</h2>
          <HallOfFameForm profiles={allProfiles} />
        </div>
      )}
    </div>
  );
}
