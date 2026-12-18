// Standings math shared by the league page, rosters and Hall of Fame.
// Scoring is unchanged: a castaway's placement is their point value.

export interface ScoredPick {
  profile_id: string;
  display_name: string;
  player_id: string;
  player_name: string;
  placement: number | null;
  pick_number: number;
  round: number;
}

export interface Standing {
  profileId: string;
  name: string;
  points: number;
}

// Points per member, counting only boots up to `throughEpisode` when given.
// Boots with no episode recorded count from the very start.
export function standingsAt(
  picks: ScoredPick[],
  episodeOf: Map<string, number | null>,
  throughEpisode?: number
): Standing[] {
  const byMember = new Map<string, Standing>();
  for (const p of picks) {
    if (!byMember.has(p.profile_id)) {
      byMember.set(p.profile_id, { profileId: p.profile_id, name: p.display_name, points: 0 });
    }
    if (p.placement === null) continue;
    const ep = episodeOf.get(p.player_id) ?? 0;
    if (throughEpisode === undefined || ep <= throughEpisode) {
      byMember.get(p.profile_id)!.points += p.placement;
    }
  }
  return [...byMember.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

// Competition ranking: ties share a rank (1, 2, 2, 4).
export function ranks(standings: Standing[]): Map<string, number> {
  const out = new Map<string, number>();
  standings.forEach((s, i) => {
    const prev = standings[i - 1];
    out.set(s.profileId, prev && prev.points === s.points ? out.get(prev.profileId)! : i + 1);
  });
  return out;
}

export function latestEpisode(episodeOf: Map<string, number | null>): number {
  let max = 0;
  for (const ep of episodeOf.values()) if (ep && ep > max) max = ep;
  return max;
}
