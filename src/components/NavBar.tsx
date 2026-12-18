import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";

export default async function NavBar() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="sticky top-0 z-20 bg-stone-950/95 backdrop-blur text-white border-b border-white/10 pt-[env(safe-area-inset-top)]">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
        <Link href={user ? "/dashboard" : "/"} className="font-bold tracking-tight whitespace-nowrap">
          🔥 <span className="hidden sm:inline">Survivor Fantasy Draft</span><span className="sm:hidden">Survivor Draft</span>
        </Link>
        <nav className="flex items-center gap-3 sm:gap-4">
          {user ? (
            <>
              <Link href="/dashboard" className="text-sm text-white/70 hover:text-white">
                Leagues
              </Link>
              <Link href="/hall-of-fame" className="text-sm text-white/70 hover:text-white">
                <span className="hidden sm:inline">Hall of Fame</span>
                <span className="sm:hidden">🏆 HoF</span>
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm text-white/70 hover:text-white">
                Log in
              </Link>
              <Link
                href="/signup"
                className="text-sm bg-orange-600 text-white px-3 py-1.5 rounded-lg font-semibold hover:bg-orange-500"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
