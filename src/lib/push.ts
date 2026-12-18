import webpush from "web-push";
import { createClient } from "@/lib/supabase/server";

let configured: boolean | null = null;

function configure(): boolean {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    configured = false;
    return false;
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:noreply@example.com",
    publicKey,
    privateKey
  );
  configured = true;
  return true;
}

// Sends "you're up" to whoever is on the clock in this league's draft.
// Runs as the signed-in user; the database function only reveals the
// on-the-clock drafter's devices, and only to members of the league.
// Silently does nothing when push isn't set up (no VAPID keys).
export async function notifyOnClock(leagueId: string) {
  if (!configure()) return;
  try {
    const supabase = await createClient();
    const [{ data: subs }, { data: league }] = await Promise.all([
      supabase.rpc("get_on_clock_subscriptions", { p_league_id: leagueId }),
      supabase.from("leagues").select("name").eq("id", leagueId).single(),
    ]);
    if (!subs?.length) return;

    const payload = JSON.stringify({
      title: "🔥 You're on the clock!",
      body: `It's your pick in ${league?.name ?? "your league"}.`,
      url: `/leagues/${leagueId}/draft`,
      tag: `draft-${leagueId}`,
    });

    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
            { TTL: 600, urgency: "high" }
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await supabase.rpc("delete_push_subscription", { p_endpoint: s.endpoint });
          }
        }
      })
    );
  } catch {
    // Never let a notification problem break a pick.
  }
}
