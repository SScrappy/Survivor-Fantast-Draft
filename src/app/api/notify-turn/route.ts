import { notifyOnClock } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";

// Called by the draft board right after a pick lands, so the next drafter
// gets a "you're up" push.
export async function POST(request: Request) {
  const { leagueId } = (await request.json().catch(() => ({}))) as { leagueId?: string };
  if (!leagueId) return new Response("Missing leagueId", { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  await notifyOnClock(leagueId);
  return Response.json({ ok: true });
}
