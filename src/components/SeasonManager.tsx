"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  removeTribe,
  saveTribe,
  setPlayerPhoto,
  setPlayerResult,
  setPlayerTribe,
} from "@/lib/actions/leagues";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/Avatar";
import { TRIBE_SWATCHES, colorFor, tribeColorMap } from "@/lib/tribes";
import TribeChip from "@/components/TribeChip";

interface PlayerRow {
  id: string;
  name: string;
  tribe: string | null;
  placement: number | null;
  eliminated_episode: number | null;
  photo_url: string | null;
}

interface TribeRow {
  id: string;
  name: string;
  color: string;
}

type Tab = "points" | "tribes" | "photos";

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

  const latestEpisode = Math.max(0, ...players.map((p) => p.eliminated_episode ?? 0));
  const [episode, setEpisode] = useState(Math.max(1, latestEpisode));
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
      <div className="grid grid-cols-3 gap-1 p-1 bg-white/80 border border-stone-200 rounded-xl">
        {(["points", "tribes", "photos"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`py-2.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === t ? "bg-stone-900 text-white" : "text-stone-600"
            }`}
          >
            {t === "points" ? "Points" : t === "tribes" ? "Tribes" : "Photos"}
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
          <div className="flex items-center justify-between gap-3 bg-stone-900 text-white rounded-xl px-4 py-3">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-amber-300 font-semibold">
                Recording boots for
              </div>
              <div className="text-lg font-bold">Episode {episode}</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Previous episode"
                onClick={() => setEpisode((e) => Math.max(1, e - 1))}
                className="w-11 h-11 rounded-lg bg-white/10 text-xl font-bold"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Next episode"
                onClick={() => setEpisode((e) => e + 1)}
                className="w-11 h-11 rounded-lg bg-white/10 text-xl font-bold"
              >
                +
              </button>
            </div>
          </div>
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
                  <Avatar
                    name={player.name}
                    photoUrl={player.photo_url}
                    color={color}
                    size={36}
                    out={player.placement !== null}
                  />
                  <div className="flex-1 min-w-0">
                    <div
                      className={`font-medium truncate ${
                        player.placement !== null ? "text-stone-500" : ""
                      }`}
                    >
                      {player.name}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {player.tribe && color && <TribeChip name={player.tribe} color={color} />}
                      {player.placement !== null && (
                        <select
                          aria-label={`Episode ${player.name} went home`}
                          value={player.eliminated_episode ?? ""}
                          disabled={pendingId === player.id}
                          onChange={(e) =>
                            run(player.id, () =>
                              setPlayerResult(
                                leagueId,
                                player.id,
                                player.placement,
                                e.target.value ? Number(e.target.value) : null
                              )
                            )
                          }
                          className="text-xs border border-stone-300 rounded-md px-1.5 py-0.5 bg-white"
                        >
                          <option value="">Ep ?</option>
                          {Array.from({ length: Math.max(episode, latestEpisode, 14) }, (_, i) => i + 1).map(
                            (n) => (
                              <option key={n} value={n}>
                                Ep {n}
                              </option>
                            )
                          )}
                        </select>
                      )}
                    </div>
                  </div>
                  <select
                    aria-label={`Points for ${player.name}`}
                    value={player.placement ?? ""}
                    disabled={pendingId === player.id}
                    onChange={(e) =>
                      run(player.id, () =>
                        setPlayerResult(
                          leagueId,
                          player.id,
                          e.target.value ? Number(e.target.value) : null,
                          episode
                        )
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
      ) : tab === "photos" ? (
        <PhotoGrid
          players={players}
          colors={colors}
          season={season}
          pendingId={pendingId}
          onSaved={(id, url) => run(id, () => setPlayerPhoto(leagueId, id, url))}
          onError={setError}
        />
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

// Shrinks a phone photo to a 320px square JPEG before upload.
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 320;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    Math.max(0, (bitmap.height - side) / 2 - side * 0.1),
    side,
    side,
    0,
    0,
    320,
    320
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read photo"))), "image/jpeg", 0.85)
  );
}

function PhotoGrid({
  players,
  colors,
  season,
  pendingId,
  onSaved,
  onError,
}: {
  players: PlayerRow[];
  colors: Record<string, string>;
  season: string;
  pendingId: string | null;
  onSaved: (playerId: string, url: string | null) => void;
  onError: (message: string) => void;
}) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  async function upload(player: PlayerRow, file: File) {
    setUploadingId(player.id);
    try {
      const blob = await toSquareJpeg(file);
      const supabase = createClient();
      const folder = season.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const path = `${folder}/${player.id}-${crypto.randomUUID().slice(0, 8)}.jpg`;
      const { error } = await supabase.storage
        .from("castaways")
        .upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("castaways").getPublicUrl(path);
      onSaved(player.id, data.publicUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingId(null);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-stone-500">
        Tap a castaway to pick a photo from your phone. It&apos;s cropped to a square and shrunk
        automatically. Shows up for every league drafting {season}.
      </p>
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
        {[...players]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((player) => {
            const busy = uploadingId === player.id || pendingId === player.id;
            return (
              <li key={player.id} className="text-center">
                <label className={`block cursor-pointer ${busy ? "opacity-50" : ""}`}>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) upload(player, f);
                    }}
                  />
                  <span className="inline-block">
                    <Avatar
                      name={player.name}
                      photoUrl={player.photo_url}
                      color={colorFor(player.tribe, colors)}
                      size={76}
                    />
                  </span>
                  <span className="block text-xs font-medium mt-1.5 leading-tight line-clamp-2">
                    {busy ? "Uploading…" : player.name}
                  </span>
                </label>
                {player.photo_url && !busy && (
                  <button
                    type="button"
                    onClick={() => onSaved(player.id, null)}
                    className="text-[11px] text-stone-400 underline mt-0.5"
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          })}
      </ul>
    </div>
  );
}
