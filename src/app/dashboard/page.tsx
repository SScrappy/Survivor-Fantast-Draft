import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { joinLeagueByCode } from "@/lib/actions/leagues";
import InstallHint from "@/components/InstallHint";

export default async function DashboardPage({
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

  const { data: memberships } = await supabase
    .from("league_members")
    .select("league_id")
    .eq("profile_id", user.id);

  const leagueIds = (memberships ?? []).map((m) => m.league_id);

  const { data: leagues } = leagueIds.length
    ? await supabase
        .from("leagues")
        .select("id, name, season, status, num_drafters, num_rounds")
        .in("id", leagueIds)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <div className="space-y-6">
      <section className="relative -mx-4 sm:mx-0 -mt-6 sm:mt-0 sm:rounded-2xl overflow-hidden text-white">
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-[45%_60%]"
          style={{ backgroundImage: "url(/island.webp)" }}
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
        <div className="relative min-h-[210px] sm:min-h-[260px] px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-7 flex items-end justify-between gap-3">
          <div>
            <Image
              src="/survivor-52-logo.webp"
              alt="Survivor 52"
              width={900}
              height={570}
              priority
              className="w-28 sm:w-36 h-auto mb-2 drop-shadow-[0_6px_16px_rgba(0,0,0,0.5)]"
            />
            <h1 className="text-3xl font-black tracking-tight drop-shadow">My Leagues</h1>
          </div>
          <Link
            href="/leagues/new"
            className="shrink-0 bg-orange-600 text-white font-semibold px-4 py-2.5 rounded-xl hover:bg-orange-500 text-sm shadow-lg shadow-orange-900/40"
          >
            + New league
          </Link>
        </div>
      </section>

      <InstallHint />

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {!leagues || leagues.length === 0 ? (
        <p className="text-stone-600">
          You&apos;re not in any leagues yet. Create one, or join with an invite code below.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {leagues.map((league) => (
            <li key={league.id}>
              <Link
                href={`/leagues/${league.id}`}
                className="flex items-center gap-3 border border-stone-200 rounded-xl p-4 bg-white hover:border-orange-400 active:bg-stone-50 transition-colors"
              >
                <span aria-hidden className="text-2xl">🔥</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold truncate">{league.name}</h2>
                    <StatusBadge status={league.status} />
                  </div>
                  <p className="text-sm text-stone-600 mt-0.5">
                    {league.season} · {league.num_drafters} drafters · {league.num_rounds} rounds
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details
        className="group border border-stone-200 rounded-xl bg-white sm:max-w-sm"
        open={!leagues || leagues.length === 0 || !!error}
      >
        <summary className="list-none cursor-pointer px-4 py-3.5 flex items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
          Join a league with a code
          <span className="text-stone-400 transition-transform group-open:rotate-45 text-xl leading-none">+</span>
        </summary>
        <form action={joinLeagueByCode} className="flex gap-2 px-4 pb-4">
          <input
            name="code"
            placeholder="Invite code"
            required
            autoComplete="off"
            autoCapitalize="none"
            className="flex-1 min-w-0 border border-stone-300 rounded-lg px-3 py-2 text-base"
          />
          <button
            type="submit"
            className="bg-stone-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-stone-700"
          >
            Join
          </button>
        </form>
      </details>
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
