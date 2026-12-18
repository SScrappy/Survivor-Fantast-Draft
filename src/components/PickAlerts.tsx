"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type State = "loading" | "unsupported" | "needs-install" | "off" | "on" | "blocked";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

// Lets a drafter turn on "you're up" push notifications for this device.
export default function PickAlerts() {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    (async () => {
      if (!vapidKey || !("serviceWorker" in navigator)) return setState("unsupported");
      if (!("PushManager" in window) || !("Notification" in window)) {
        return setState(isIos() && !isStandalone() ? "needs-install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [vapidKey]);

  async function turnOn() {
    if (!vapidKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        }));
      const json = sub.toJSON();
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !json.endpoint || !json.keys) throw new Error("Could not save subscription");
      await supabase.from("push_subscriptions").upsert(
        {
          profile_id: user.id,
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        { onConflict: "endpoint" }
      );
      setState("on");
    } catch {
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  if (dismissed || state === "loading" || state === "unsupported" || state === "on") return null;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <span aria-hidden className="text-xl">🔔</span>
      <div className="flex-1">
        {state === "needs-install" && (
          <>
            <strong>Want a buzz when it&apos;s your pick?</strong> On iPhone, tap Share → Add to Home
            Screen, open the app from there, then turn on alerts.
          </>
        )}
        {state === "blocked" && (
          <>Notifications are blocked for this site. Turn them on in your phone&apos;s settings to get pick alerts.</>
        )}
        {state === "off" && <strong>Get a notification when it&apos;s your pick.</strong>}
      </div>
      {state === "off" ? (
        <button
          type="button"
          onClick={turnOn}
          disabled={busy}
          className="shrink-0 bg-stone-900 text-white rounded-lg px-3 py-2 font-semibold disabled:opacity-50"
        >
          {busy ? "…" : "Turn on"}
        </button>
      ) : (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-amber-700 text-lg px-1"
        >
          ×
        </button>
      )}
    </div>
  );
}
