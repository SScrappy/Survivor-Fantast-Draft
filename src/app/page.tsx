import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="relative -mx-4 -my-6 sm:-my-8 min-h-[calc(100svh-57px)] flex items-end sm:items-center overflow-hidden">
      <div
        aria-hidden
        className="absolute inset-0 bg-cover bg-[45%_55%]"
        style={{ backgroundImage: "url(/island.webp)" }}
      />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />

      <div className="relative w-full max-w-2xl mx-auto px-6 pb-14 sm:pb-0 text-white space-y-5 text-center">
        <Image
          src="/survivor-52-logo.webp"
          alt="Survivor 52"
          width={900}
          height={570}
          priority
          className="mx-auto w-64 sm:w-80 h-auto drop-shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
        />
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight drop-shadow">
          Draft your Survivor season.
        </h1>
        <p className="text-white/85 text-base sm:text-lg">
          Create a league, invite your friends, and live-draft the castaways. Snake order,
          real-time picks, standings all season long.
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <Link
            href="/signup"
            className="bg-orange-600 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-orange-500 shadow-lg shadow-orange-900/40"
          >
            Get started
          </Link>
          <Link
            href="/login"
            className="bg-white/10 backdrop-blur border border-white/30 font-semibold px-6 py-3.5 rounded-xl hover:bg-white/20"
          >
            Log in
          </Link>
        </div>
      </div>
    </div>
  );
}
