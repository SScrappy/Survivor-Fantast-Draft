import Avatar from "@/components/Avatar";
import { colorFor, type TribeColorMap } from "@/lib/tribes";
import { ranks, standingsAt, type ScoredPick } from "@/lib/standings";

interface BootedPlayer {
  id: string;
  name: string;
  tribe: string | null;
  photo_url: string | null;
  placement: number;
}

// "Episode N results": who went home, whose roster it hit, and how the
// standings moved compared with the episode before.
export default function TonightsResults({
  episode,
  boots,
  picks,
  episodeOf,
  tribeColors,
  currentUserId,
}: {
  episode: number;
  boots: BootedPlayer[];
  picks: ScoredPick[];
  episodeOf: Map<string, number | null>;
  tribeColors: TribeColorMap;
  currentUserId: string;
}) {
  const ownerOf = new Map(picks.map((p) => [p.player_id, p.display_name]));
  const now = standingsAt(picks, episodeOf, episode);
  const before = standingsAt(picks, episodeOf, episode - 1);
  const rankNow = ranks(now);
  const rankBefore = ranks(before);
  const pointsBefore = new Map(before.map((s) => [s.profileId, s.points]));

  return (
    <section className="rounded-2xl overflow-hidden border border-stone-800 bg-stone-950 text-white">
      <div className="px-4 pt-4 pb-3 flex items-baseline justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-amber-300">
            The tribe has spoken
          </p>
          <h2 className="text-xl font-black">Episode {episode} results</h2>
        </div>
        <span aria-hidden className="text-2xl">🔥</span>
      </div>

      <ul className="px-4 space-y-2">
        {[...boots]
          .sort((a, b) => a.placement - b.placement)
          .map((b) => (
            <li key={b.id} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
              <Avatar
                name={b.name}
                photoUrl={b.photo_url}
                color={colorFor(b.tribe, tribeColors)}
                size={44}
                out
              />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{b.name} is out</div>
                <div className="text-xs text-white/60">
                  {ownerOf.has(b.id) ? `Drafted by ${ownerOf.get(b.id)}` : "Undrafted in this league"}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-bold text-amber-300">+{b.placement}</div>
                <div className="text-[10px] text-white/50 uppercase">pts locked</div>
              </div>
            </li>
          ))}
      </ul>

      <div className="px-4 pt-4 pb-4">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-white/50 mb-2">Standings</h3>
        <ol className="divide-y divide-white/10">
          {now.map((s) => {
            const r = rankNow.get(s.profileId)!;
            const moved = (rankBefore.get(s.profileId) ?? r) - r;
            const gained = s.points - (pointsBefore.get(s.profileId) ?? 0);
            return (
              <li
                key={s.profileId}
                className={`flex items-center gap-3 py-2 ${s.profileId === currentUserId ? "text-amber-200" : ""}`}
              >
                <span className="w-6 text-white/40 tabular-nums">#{r}</span>
                <span className="flex-1 min-w-0 truncate font-medium">{s.name}</span>
                {gained > 0 && <span className="text-xs text-white/50 tabular-nums">+{gained}</span>}
                <span className="w-14 text-right font-bold tabular-nums">{s.points} pts</span>
                <span
                  className={`w-9 text-right text-xs font-semibold tabular-nums ${
                    moved > 0 ? "text-emerald-400" : moved < 0 ? "text-red-400" : "text-white/30"
                  }`}
                  aria-label={moved > 0 ? `up ${moved}` : moved < 0 ? `down ${-moved}` : "no change"}
                >
                  {moved > 0 ? `▲${moved}` : moved < 0 ? `▼${-moved}` : "–"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
