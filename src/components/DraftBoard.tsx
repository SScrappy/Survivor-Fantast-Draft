"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { LeagueStatus, Pick, Player } from "@/types/database";
import TribeChip from "@/components/TribeChip";
import Avatar from "@/components/Avatar";
import PickAlerts from "@/components/PickAlerts";
import { undoLastPick } from "@/lib/actions/leagues";
import { colorFor, type TribeColorMap } from "@/lib/tribes";

interface Member {
  id: string;
  profileId: string;
  displayName: string;
  draftPosition: number;
}

function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

// Short two-tone chime for "you're up", made with Web Audio (no sound file).
function chime() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  } catch {
    // Sound is a nicety; ignore if the browser blocks it.
  }
}

export default function DraftBoard({
  league,
  members,
  players,
  initialPicks,
  currentUserId,
  tribeColors,
  isOwner,
}: {
  league: {
    id: string;
    status: LeagueStatus;
    numDrafters: number;
    numRounds: number;
    season: string;
    name: string;
    pickSeconds: number | null;
    turnStartedAt: string | null;
  };
  members: Member[];
  players: Player[];
  initialPicks: Pick[];
  currentUserId: string;
  tribeColors: TribeColorMap;
  isOwner: boolean;
}) {
  const [picks, setPicks] = useState<Pick[]>(initialPicks);
  const [status, setStatus] = useState<LeagueStatus>(league.status);
  const [turnStartedAt, setTurnStartedAt] = useState<string | null>(league.turnStartedAt);
  const [pendingPlayerId, setPendingPlayerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [undoing, startUndo] = useTransition();

  const refetchPicks = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("picks")
      .select("id, league_id, round, pick_number, profile_id, player_id, created_at")
      .eq("league_id", league.id)
      .order("pick_number", { ascending: true });
    if (data) setPicks(data);
  }, [league.id]);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    // @supabase/ssr's cookie-backed browser client doesn't automatically push
    // the session JWT into the Realtime websocket connection the way the
    // plain supabase-js client does — without this, Realtime authorizes the
    // connection as `anon`, and RLS silently filters out every event. Setting
    // it explicitly before subscribing ensures the connection carries the
    // user's token so `is_league_member()` (and RLS generally) evaluates
    // correctly server-side.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (session) supabase.realtime.setAuth(session.access_token);

      channel = supabase
        .channel(`league-${league.id}-draft`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "picks", filter: `league_id=eq.${league.id}` },
          (payload) => {
            const newPick = payload.new as Pick;
            setPicks((prev) => (prev.some((p) => p.id === newPick.id) ? prev : [...prev, newPick]));
            setPendingPlayerId(null);
          }
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "leagues", filter: `id=eq.${league.id}` },
          (payload) => {
            const next = payload.new as { status: LeagueStatus; turn_started_at: string | null };
            setStatus(next.status);
            setTurnStartedAt(next.turn_started_at);
            // Every pick and every undo touches the league row, so re-sync
            // picks here; that's how an undo reaches everyone's screen.
            refetchPicks();
          }
        )
        .subscribe();
    });

    // Catch up after the phone was locked or the app was in the background.
    const onVisible = () => {
      if (document.visibilityState === "visible") refetchPicks();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [league.id, refetchPicks]);

  const membersByPosition = useMemo(
    () => new Map(members.map((m) => [m.draftPosition, m])),
    [members]
  );
  const memberByProfileId = useMemo(
    () => new Map(members.map((m) => [m.profileId, m])),
    [members]
  );

  const totalPicks = league.numDrafters * league.numRounds;
  const picksMade = picks.length;
  const draftComplete = picksMade >= totalPicks || status === "complete";

  const round = Math.min(Math.floor(picksMade / league.numDrafters) + 1, league.numRounds);
  const posInRound = (picksMade % league.numDrafters) + 1;
  const expectedPosition = round % 2 === 1 ? posInRound : league.numDrafters - posInRound + 1;
  const currentMember = draftComplete ? null : membersByPosition.get(expectedPosition);
  const isMyTurn = status === "live" && !draftComplete && currentMember?.profileId === currentUserId;

  // Pick clock
  const clockOn = status === "live" && !draftComplete && !!league.pickSeconds && !!turnStartedAt;
  useEffect(() => {
    if (!clockOn) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [clockOn]);
  // `now` starts empty so server and phone render the same thing; the clock
  // appears on the first tick after the page loads.
  const secondsLeft = clockOn && now !== null
    ? league.pickSeconds! - (now - new Date(turnStartedAt!).getTime()) / 1000
    : null;
  const timeUp = secondsLeft !== null && secondsLeft <= 0;
  const clockFraction =
    secondsLeft !== null ? Math.max(0, Math.min(1, secondsLeft / league.pickSeconds!)) : 0;

  // "You're up" alert while the app is open: chime, buzz, and flash the tab title.
  const wasMyTurn = useRef(isMyTurn);
  useEffect(() => {
    if (isMyTurn && !wasMyTurn.current) {
      chime();
      navigator.vibrate?.([200, 100, 200]);
    }
    wasMyTurn.current = isMyTurn;
    if (!isMyTurn) return;
    const original = document.title;
    let flip = false;
    const id = setInterval(() => {
      flip = !flip;
      document.title = flip ? "🔥 Your pick!" : original;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = original;
    };
  }, [isMyTurn]);

  const pickedPlayerIds = useMemo(() => new Set(picks.map((p) => p.player_id)), [picks]);
  const availablePlayers = players.filter((p) => !pickedPlayerIds.has(p.id));

  const orderedPicks = useMemo(
    () => [...picks].sort((a, b) => b.pick_number - a.pick_number),
    [picks]
  );
  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const lastPick = orderedPicks[0];

  async function makePick(playerId: string) {
    if (!isMyTurn || pendingPlayerId) return;
    setError(null);
    setPendingPlayerId(playerId);
    const supabase = createClient();
    const { error } = await supabase.from("picks").insert({
      league_id: league.id,
      player_id: playerId,
    });
    if (error) {
      setError(error.message);
      setPendingPlayerId(null);
      return;
    }
    // On success, the realtime INSERT event above updates local state.
    // Let the next drafter know they're up.
    fetch("/api/notify-turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leagueId: league.id }),
    }).catch(() => {});
  }

  function undo() {
    if (!lastPick) return;
    const name = playerById.get(lastPick.player_id)?.name ?? "the last pick";
    const who = memberByProfileId.get(lastPick.profile_id)?.displayName ?? "someone";
    if (!confirm(`Undo pick #${lastPick.pick_number}: ${who} → ${name}?`)) return;
    setError(null);
    startUndo(async () => {
      const result = await undoLastPick(league.id);
      if (result.error) setError(result.error);
      await refetchPicks();
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/leagues/${league.id}`} className="text-sm text-stone-500">
            ← League
          </Link>
          <h1 className="text-2xl font-bold">{league.name}</h1>
          <p className="text-stone-600 text-sm">
            {league.season} · Round {round} of {league.numRounds} · Pick{" "}
            {Math.min(picksMade + 1, totalPicks)} of {totalPicks}
          </p>
        </div>
        {isOwner && lastPick && (
          <button
            type="button"
            onClick={undo}
            disabled={undoing}
            className="shrink-0 border border-stone-300 bg-white rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {undoing ? "Undoing…" : "↶ Undo pick"}
          </button>
        )}
      </div>

      {status === "live" && !draftComplete && <PickAlerts />}

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {draftComplete ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 flex items-center justify-between">
          <span className="font-medium">Draft complete!</span>
          <Link href={`/leagues/${league.id}/rosters`} className="underline text-sm">
            View final rosters →
          </Link>
        </div>
      ) : status !== "live" ? (
        <p className="text-stone-600">This draft hasn&apos;t started yet.</p>
      ) : (
        <div
          className={`sticky top-[calc(57px+env(safe-area-inset-top))] z-10 rounded-xl px-4 py-3 border shadow-sm overflow-hidden ${
            isMyTurn
              ? "bg-orange-600 border-orange-700 text-white"
              : "bg-white border-stone-200 text-stone-700"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            {isMyTurn ? (
              <span className="font-bold text-lg">🔥 You&apos;re up — pick a castaway</span>
            ) : (
              <span>
                On the clock: <span className="font-semibold">{currentMember?.displayName}</span>
              </span>
            )}
            {secondsLeft !== null && (
              <span
                className={`font-mono font-bold tabular-nums text-lg ${
                  timeUp ? "animate-pulse" : ""
                } ${!isMyTurn && (timeUp || secondsLeft < 15) ? "text-red-600" : ""}`}
              >
                {timeUp ? "Time's up" : formatClock(secondsLeft)}
              </span>
            )}
          </div>
          {secondsLeft !== null && (
            <div
              aria-hidden
              className={`absolute left-0 bottom-0 h-1 ${
                isMyTurn ? "bg-white/70" : secondsLeft < 15 ? "bg-red-500" : "bg-orange-500"
              }`}
              style={{ width: `${clockFraction * 100}%`, transition: "width 0.5s linear" }}
            />
          )}
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-3">
          <h2 className="font-semibold">Available castaways ({availablePlayers.length})</h2>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {availablePlayers.map((player) => {
              const color = colorFor(player.tribe, tribeColors);
              return (
                <button
                  key={player.id}
                  onClick={() => makePick(player.id)}
                  disabled={!isMyTurn || pendingPlayerId !== null}
                  className={`flex items-center gap-3 text-left border rounded-xl p-3 bg-white transition-colors disabled:cursor-not-allowed ${
                    isMyTurn ? "border-stone-300 active:bg-orange-50 hover:border-orange-400" : "border-stone-200"
                  } ${pendingPlayerId && pendingPlayerId !== player.id ? "opacity-50" : ""}`}
                >
                  <Avatar name={player.name} photoUrl={player.photo_url} color={color} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold truncate">
                      {player.name}
                      {pendingPlayerId === player.id && (
                        <span className="text-stone-400 font-normal"> — picking…</span>
                      )}
                    </span>
                    {player.tribe && color && (
                      <span className="block mt-0.5">
                        <TribeChip name={player.tribe} color={color} />
                      </span>
                    )}
                    {player.bio && (
                      <span className="block text-xs text-stone-500 mt-0.5 truncate">{player.bio}</span>
                    )}
                  </span>
                </button>
              );
            })}
            {availablePlayers.length === 0 && (
              <p className="text-sm text-stone-500">No castaways left.</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="font-semibold mb-2">Draft order</h2>
            <ol className="border border-stone-200 rounded-xl bg-white divide-y divide-stone-200 overflow-hidden">
              {members.map((m) => (
                <li
                  key={m.id}
                  className={`px-3 py-2 text-sm flex items-center justify-between ${
                    currentMember?.id === m.id ? "bg-orange-50 font-semibold" : ""
                  }`}
                >
                  <span>
                    #{m.draftPosition} {m.displayName}
                    {m.profileId === currentUserId && <span className="text-stone-400"> (you)</span>}
                  </span>
                  {currentMember?.id === m.id && <span aria-hidden>🔥</span>}
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h2 className="font-semibold mb-2">Recent picks</h2>
            <ul className="border border-stone-200 rounded-xl bg-white divide-y divide-stone-200 max-h-96 overflow-y-auto">
              {orderedPicks.map((pick) => {
                const player = playerById.get(pick.player_id);
                const color = colorFor(player?.tribe, tribeColors);
                return (
                  <li key={pick.id} className="px-3 py-2 text-sm flex items-center gap-2.5">
                    <Avatar
                      name={player?.name ?? "?"}
                      photoUrl={player?.photo_url}
                      color={color}
                      size={28}
                    />
                    <span className="min-w-0">
                      <span className="text-stone-400">#{pick.pick_number}</span>{" "}
                      <span className="font-medium">
                        {memberByProfileId.get(pick.profile_id)?.displayName ?? "Someone"}
                      </span>{" "}
                      drafted <span className="font-medium">{player?.name ?? "a castaway"}</span>
                    </span>
                  </li>
                );
              })}
              {orderedPicks.length === 0 && (
                <li className="px-3 py-2 text-sm text-stone-500">No picks yet.</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
