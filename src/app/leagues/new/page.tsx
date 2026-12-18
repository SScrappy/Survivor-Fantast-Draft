import { createLeague } from "@/lib/actions/leagues";
import { createClient } from "@/lib/supabase/server";

function seasonNumber(season: string): number {
  const m = season.match(/(\d+)(?!.*\d)/);
  return m ? Number(m[1]) : -Infinity;
}

export default async function NewLeaguePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: seasonRows } = await supabase.from("players").select("season");
  const seasons = [...new Set((seasonRows ?? []).map((r) => r.season))].sort(
    (a, b) => seasonNumber(b) - seasonNumber(a)
  );

  return (
    <div className="max-w-md mx-auto py-8">
      <h1 className="text-2xl font-bold mb-6">Create a league</h1>
      {error && (
        <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2.5 text-base">
          {error}
        </p>
      )}
      <form action={createLeague} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="name">
            League name
          </label>
          <input
            id="name"
            name="name"
            required
            className="w-full border border-stone-300 rounded-md px-3 py-2.5 text-base"
            placeholder="Office Survivor Pool"
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="season">
            Season
          </label>
          {seasons.length > 0 ? (
            <select
              id="season"
              name="season"
              defaultValue={seasons[0]}
              required
              className="w-full border border-stone-300 rounded-lg px-3 py-2.5 text-base bg-white"
            >
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="season"
              name="season"
              defaultValue="Survivor 52"
              required
              className="w-full border border-stone-300 rounded-lg px-3 py-2.5 text-base"
            />
          )}
          <p className="text-xs text-stone-500 mt-1">
            Newest season with a loaded cast is picked by default.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="numDrafters">
              Number of drafters
            </label>
            <input
              id="numDrafters"
              name="numDrafters"
              type="number"
              min={2}
              max={20}
              defaultValue={8}
              required
              className="w-full border border-stone-300 rounded-md px-3 py-2.5 text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1" htmlFor="numRounds">
              Number of rounds
            </label>
            <input
              id="numRounds"
              name="numRounds"
              type="number"
              min={1}
              max={30}
              defaultValue={3}
              required
              className="w-full border border-stone-300 rounded-md px-3 py-2.5 text-base"
            />
          </div>
        </div>
        <button
          type="submit"
          className="w-full bg-stone-900 text-white rounded-md py-2.5 hover:bg-stone-700"
        >
          Create league
        </button>
      </form>
    </div>
  );
}
