"use client";

import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

const KEY = "install-hint-dismissed";

// Nudges people to add the app to their home screen (full-screen, app icon,
// and on iPhone it's required for pick notifications).
export default function InstallHint() {
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "1";
    } catch {}
    const mobile = /iphone|ipad|ipod|android/i.test(navigator.userAgent);
    if (standalone || dismissed || !mobile) return;
    // Deferred so the hint renders after hydration (no server/client mismatch).
    const t = setTimeout(() => {
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setShow(true);
    }, 0);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  }

  if (!show) return null;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" className="w-10 h-10 rounded-xl shrink-0" />
      <div className="flex-1">
        <div className="font-semibold">Add Survivor Draft to your home screen</div>
        <div className="text-stone-600 text-xs">
          {ios
            ? "Tap Share, then “Add to Home Screen”. Needed on iPhone for pick alerts."
            : prompt
              ? "Opens full-screen like a real app."
              : "Open your browser menu and choose “Add to Home screen”."}
        </div>
      </div>
      {prompt ? (
        <button
          type="button"
          onClick={async () => {
            await prompt.prompt();
            dismiss();
          }}
          className="shrink-0 bg-orange-600 text-white rounded-lg px-3 py-2 font-semibold"
        >
          Install
        </button>
      ) : (
        <button type="button" aria-label="Dismiss" onClick={dismiss} className="shrink-0 text-stone-400 text-lg px-1">
          ×
        </button>
      )}
    </div>
  );
}
