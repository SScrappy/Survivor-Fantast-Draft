import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { setPickTimer, startDraft } from "@/lib/actions/leagues";
import TonightsResults from "@/components/TonightsResults";
import { tribeColorMap } from "@/lib/tribes";
import { latestEpisode, type ScoredPick } from "@/lib/standings";
import DraftOrderEditor from "@/components/DraftOrderEditor";

export default async function LeaguePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: league } = await supabase.from("leagues").select("*").eq("id", id).single();
  if (!league) notFound();

  const { data: memberRows } = await supabase
    .from("league_members")
    .select("id, profile_id, draft_position")
    .eq("league_id", id)
    .order("draft_position", { ascending: true, nullsFirst: false });

  const profileIds = (memberRows ?? []).map((m) => m.profile_id);
  const { data: profiles } = profileIds.length
    ? await supabase.from("profiles").select("id, display_name").in("id", profileIds)
    : { data: [] };

  const nameById = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));
  const members = (memberRows ?? []).map((m) => ({
    id: m.id,
    profileId: m.profile_id,
    displayName: nameById.get(m.profile_id) ?? "Unknown",
    draftPosition: m.draft_position,
  }));

  const isOwner = league.owner_id === user!.id;
  const isFull = members.length === league.num_drafters;

  // Data for the "Episode N results" card.
  const showResults = league.status !== "pending";
  const [{ data: seasonPlayers }, { data: rosterRows }, { data: tribes }] = showResults
    ? await Promise.all([
        supabase
          .from("players")
          .select("id, name, tribe, photo_url, placement, eliminated_episode")
          .eq("season", league.season),
        supabase.from("rosters").select("*").eq("league_id", id),
        supabase.from("tribes").select("name, color").eq("season", league.season),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const episodeOf = new Map((seasonPlayers ?? []).map((p) => [p.id, p.eliminated_episode]));
  const lastEp = latestEpisode(episodeOf);
  const lastBoots = (seasonPlayers ?? [])
    .filter((p) => p.eliminated_episode === lastEp && p.placement !== null)
    .map((p) => ({ ...p, placement: p.placement! }));

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{league.name}</h1>
          <StatusBadge status={league.status} />
        </div>
        <p className="text-stone-600 mt-1">
          {league.season} · {league.num_drafters} drafters · {league.num_rounds} rounds
        </p>
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {league.status === "pending" && isOwner && (
        <div className="bg-white border border-stone-200 rounded-lg p-4 max-w-sm">
          <h2 className="font-semibold mb-1">Invite drafters</h2>
          <p className="text-sm text-stone-600 mb-2">
            Share this code — anyone with it can join from their dashboard.
          </p>
          <code className="block bg-stone-100 rounded-md px-3 py-2 text-lg tracking-widest text-center">
            {league.invite_code}
          </code>
          <p className="text-xs text-stone-500 mt-2">
            {members.length} / {league.num_drafters} joined
          </p>
        </div>
      )}

      {league.status === "pending" && isOwner && (
        <form
          action={setPickTimer.bind(null, league.id)}
          className="bg-white border border-stone-200 rounded-xl p-4 max-w-sm space-y-2"
        >
          <label htmlFor="pickSeconds" className="font-semibold block">
            Pick timer
          </label>
          <p className="text-sm text-stone-600">A countdown for each pick so nobody holds up the draft.</p>
          <div className="flex gap-2">
            <select
              id="pickSeconds"
              name="pickSeconds"
              defaultValue={league.pick_seconds ?? ""}
              className="flex-1 border border-stone-300 rounded-lg px-3 py-2 text-base bg-white"
            >
              <option value="">No timer</option>
              <option value="60">1 minute</option>
              <option value="120">2 minutes</option>
              <option value="300">5 minutes</option>
              <option value="900">15 minutes</option>
              <option value="3600">1 hour</option>
            </select>
            <button type="submit" className="bg-stone-900 text-white rounded-lg px-4 text-sm font-semibold">
              Save
            </button>
          </div>
        </form>
      )}

      {league.status === "pending" && isOwner && (
        <Link
          href={`/leagues/${league.id}/manage`}
          className="inline-block border border-stone-300 bg-white rounded-lg px-4 py-2.5 text-sm font-semibold hover:bg-stone-100"
        >
          Set up tribes
        </Link>
      )}

      {league.status === "pending" && (
        <div className="space-y-3">
          <h2 className="font-semibold">Draft order</h2>
          {isOwner ? (
            isFull ? (
              <>
                <DraftOrderEditor
                  leagueId={league.id}
                  members={members.map((m) => ({
                    id: m.id,
                    displayName: m.displayName,
                    draftPosition: m.draftPosition,
                  }))}
                />
                <form action={startDraft.bind(null, league.id)}>
                  <button
                    type="submit"
                    disabled={members.some((m) => m.draftPosition === null)}
                    className="bg-emerald-700 text-white rounded-md px-4 py-2 text-sm hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Start the draft
                  </button>
                </form>
              </>
            ) : (
              <p className="text-stone-600 text-sm">
                Waiting for {league.num_drafters - members.length} more drafter(s) to join before
                you can set the order and start.
              </p>
            )
          ) : (
            <p className="text-stone-600 text-sm">
              Waiting on the league owner to set the draft order and start the draft.
            </p>
          )}
        </div>
      )}

      {league.status !== "pending" && (
        <div className="grid grid-cols-2 sm:flex gap-3">
          {isOwner && (
            <Link
              href={`/leagues/${league.id}/manage`}
              className="col-span-2 sm:col-span-1 text-center bg-orange-600 text-white rounded-lg px-4 py-3 text-sm font-semibold hover:bg-orange-700"
            >
              Enter points & tribes
            </Link>
          )}
          <Link
            href={`/leagues/${league.id}/draft`}
            className="text-center bg-stone-900 text-white rounded-lg px-4 py-3 text-sm font-semibold hover:bg-stone-700"
          >
            {league.status === "live" ? "Go to live draft" : "View draft recap"}
          </Link>
          <Link
            href={`/leagues/${league.id}/rosters`}
            className="text-center border border-stone-300 bg-white rounded-lg px-4 py-3 text-sm font-semibold hover:bg-stone-100"
          >
            Standings & rosters
          </Link>
        </div>
      )}

      {showResults && lastEp > 0 && lastBoots.length > 0 && (
        <TonightsResults
          episode={lastEp}
          boots={lastBoots}
          picks={(rosterRows ?? []) as ScoredPick[]}
          episodeOf={episodeOf}
          tribeColors={tribeColorMap(tribes)}
          currentUserId={user!.id}
        />
      )}

      <div>
        <h2 className="font-semibold mb-2">Members</h2>
        <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg bg-white">
          {members.map((m) => (
            <li key={m.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span>{m.displayName}</span>
              {m.draftPosition && (
                <span className="text-stone-500">Pick #{m.draftPosition}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    live: "bg-emerald-100 text-emerald-800",
    complete: "bg-stone-200 text-stone-700",
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles[status] ?? ""}`}>
      {status}
    </span>
  );
}
