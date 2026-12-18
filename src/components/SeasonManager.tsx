"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeTribe, saveTribe, setPlayerPlacement, setPlayerTribe } from "@/lib/actions/leagues";
import { TRIBE_SWATCHES, colorFor, tribeColorMap } from "@/lib/tribes";
import TribeChip from "@/components/TribeChip";

interface PlayerRow {
  id: string;
  name: string;
  tribe: string | null;
  placement: number | null;
}

interface TribeRow {
  id: string;
  name: string;
  color: string;
}

type Tab = "points" | "tribes";

export default function SeasonManager({
  leagueId,
  season,
  players,
  tribes,
}: {
  leagueId: string;
  season: string;
  players: PlayerRow[];
  tribes: TribeRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("points");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [newTribeName, setNewTribeName] = useState("");
  const [newTribeColor, setNewTribeColor] = useState<string>(TRIBE_SWATCHES[0].hex);

  const colors = tribeColorMap(tribes);
  const poolSize = players.length;

  function run(id: string, action: () => Promise<{ error: string | null }>) {
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      setPendingId(null);
      router.refresh();
    });
  }

  const usedPlacements = new Map(
    players.filter((p) => p.placement !== null).map((p) => [p.placement!, p.name])
  );

  // Still-in-the-game castaways first (alphabetical), then boots, latest boot first.
  const sorted = [...players].sort((a, b) => {
    if (a.placement === null && b.placement === null) return a.name.localeCompare(b.name);
    if (a.placement === null) return -1;
    if (b.placement === null) return 1;
    return b.placement - a.placement;
  });

  // Suggested next placement: one above the highest boot recorded so far.
  const nextBoot =
    usedPlacements.size === 0 ? 1 : Math.min(Math.max(...usedPlacements.keys()) + 1, poolSize);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 p-1 bg-white/80 border border-stone-200 rounded-xl">
        {(["points", "tribes"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`py-2.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === t ? "bg-stone-900 text-white" : "text-stone-600"
            }`}
          >
            {t === "points" ? "Points" : "Tribes"}
          </button>
        ))}
      </div>

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {tab === "points" ? (
        <div className="space-y-3">
          <p className="text-xs text-stone-500">
            First boot = 1 pt, Sole Survivor = {poolSize} pts. Next boot is worth{" "}
            <span className="font-semibold text-stone-700">{nextBoot} pt{nextBoot === 1 ? "" : "s"}</span>.
            Applies to every league drafting {season}.
          </p>
          <ul className="divide-y divide-stone-200 border border-stone-200 rounded-xl bg-white overflow-hidden">
            {sorted.map((player) => {
              const color = colorFor(player.tribe, colors);
              return (
                <li
                  key={player.id}
                  className={`flex items-center gap-3 px-3 py-2.5 ${
                    player.placement !== null ? "bg-stone-50" : ""
                  }`}
                  style={color ? { boxShadow: `inset 4px 0 0 ${color}` } : undefined}
                >
                  <div className="flex-1 min-w-0">
                    <div
                      className={`font-medium truncate ${
                        player.placement !== null ? "text-stone-500" : ""
                      }`}
                    >
                      {player.name}
                    </div>
                    {player.tribe && color && <TribeChip name={player.tribe} color={color} />}
                  </div>
                  <select
                    aria-label={`Points for ${player.name}`}
                    value={player.placement ?? ""}
                    disabled={pendingId === player.id}
                    onChange={(e) =>
                      run(player.id, () =>
                        setPlayerPlacement(leagueId, player.id, e.target.value ? Number(e.target.value) : null)
                      )
                    }
                    className="shrink-0 w-32 border border-stone-300 rounded-lg px-2 py-2 text-base bg-white disabled:opacity-50"
                  >
                    <option value="">Still in</option>
                    {Array.from({ length: poolSize }, (_, i) => poolSize - i).map((p) => {
                      const takenBy = usedPlacements.get(p);
                      const taken = takenBy && takenBy !== player.name;
                      return (
                        <option key={p} value={p} disabled={!!taken}>
                          {p} pt{p === 1 ? "" : "s"}
                          {p === poolSize ? " 🏆" : ""}
                          {taken ? " (taken)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
            <h2 className="font-semibold">Tribes</h2>
            {tribes.length === 0 && (
              <p className="text-sm text-stone-500">No tribes yet. Add the starting tribes below.</p>
            )}
            <ul className="space-y-2">
              {tribes.map((tribe) => (
                <li key={tribe.id} className="flex items-center gap-2">
                  <span className="flex-1">
                    <TribeChip name={tribe.name} color={tribe.color} />
                  </span>
                  <div className="flex gap-1">
                    {TRIBE_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        aria-label={`Make ${tribe.name} ${s.name}`}
                        disabled={pendingId === tribe.id}
                        onClick={() => run(tribe.id, () => saveTribe(leagueId, season, tribe.name, s.hex))}
                        className={`w-5 h-5 rounded-full ${
                          tribe.color.toLowerCase() === s.hex ? "ring-2 ring-offset-1 ring-stone-900" : ""
                        }`}
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${tribe.name}`}
                    onClick={() => {
                      if (confirm(`Delete ${tribe.name}? Castaways on it will have no tribe.`)) {
                        run(tribe.id, () => removeTribe(leagueId, tribe.id));
                      }
                    }}
                    className="text-stone-400 px-2 py-1 text-lg leading-none"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>

            <form
              className="space-y-2 pt-3 border-t border-stone-100"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newTribeName.trim();
                if (!name) return;
                run("new-tribe", async () => {
                  const r = await saveTribe(leagueId, season, name, newTribeColor);
                  if (!r.error) setNewTribeName("");
                  return r;
                });
              }}
            >
              <div className="flex gap-2">
                <input
                  value={newTribeName}
                  onChange={(e) => setNewTribeName(e.target.value)}
                  placeholder="New tribe name"
                  className="flex-1 min-w-0 border border-stone-300 rounded-lg px-3 py-2 text-base"
                />
                <button
                  type="submit"
                  disabled={pendingId === "new-tribe" || !newTribeName.trim()}
                  className="bg-stone-900 text-white rounded-lg px-4 text-sm font-semibold disabled:opacity-50"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {TRIBE_SWATCHES.map((s) => (
                  <button
                    key={s.hex}
                    type="button"
                    aria-label={s.name}
                    onClick={() => setNewTribeColor(s.hex)}
                    className={`w-7 h-7 rounded-full ${
                      newTribeColor === s.hex ? "ring-2 ring-offset-2 ring-stone-900" : ""
                    }`}
                    style={{ backgroundColor: s.hex }}
                  />
                ))}
              </div>
            </form>
          </div>

          <div className="space-y-2">
            <h2 className="font-semibold">Castaways</h2>
            <p className="text-xs text-stone-500">
              Change these again after a tribe swap or the merge.
            </p>
            <ul className="divide-y divide-stone-200 border border-stone-200 rounded-xl bg-white overflow-hidden">
              {[...players]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((player) => {
                  const color = colorFor(player.tribe, colors);
                  return (
                    <li
                      key={player.id}
                      className="flex items-center gap-3 px-3 py-2.5"
                      style={color ? { boxShadow: `inset 4px 0 0 ${color}` } : undefined}
                    >
                      <span className="flex-1 min-w-0 truncate font-medium">{player.name}</span>
                      <select
                        aria-label={`Tribe for ${player.name}`}
                        value={player.tribe ?? ""}
                        disabled={pendingId === player.id || tribes.length === 0}
                        onChange={(e) =>
                          run(player.id, () => setPlayerTribe(leagueId, player.id, e.target.value || null))
                        }
                        className="shrink-0 w-32 border border-stone-300 rounded-lg px-2 py-2 text-base bg-white disabled:opacity-50"
                      >
                        <option value="">No tribe</option>
                        {tribes.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
