import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SeasonManager from "@/components/SeasonManager";

export default async function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: league } = await supabase.from("leagues").select("*").eq("id", id).single();
  if (!league) notFound();
  if (league.owner_id !== user!.id) redirect(`/leagues/${id}`);

  const [{ data: players }, { data: tribes }] = await Promise.all([
    supabase
      .from("players")
      .select("id, name, tribe, placement, eliminated_episode, photo_url")
      .eq("season", league.season)
      .order("name", { ascending: true }),
    supabase
      .from("tribes")
      .select("id, name, color")
      .eq("season", league.season)
      .order("created_at", { ascending: true }),
  ]);

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <div>
        <Link href={`/leagues/${id}`} className="text-sm text-stone-500">
          ← {league.name}
        </Link>
        <h1 className="text-2xl font-bold mt-1">Commissioner tools</h1>
        <p className="text-stone-600 text-sm">{league.season}</p>
      </div>
      <SeasonManager
        leagueId={league.id}
        season={league.season}
        players={players ?? []}
        tribes={tribes ?? []}
      />
    </div>
  );
}
