// Tribe color helpers shared by the draft board, rosters and manage page.

export const TRIBE_SWATCHES = [
  { name: "Red", hex: "#dc2626" },
  { name: "Orange", hex: "#ea580c" },
  { name: "Yellow", hex: "#ca8a04" },
  { name: "Green", hex: "#16a34a" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Purple", hex: "#7c3aed" },
  { name: "Pink", hex: "#db2777" },
  { name: "Black", hex: "#262626" },
] as const;

export type TribeColorMap = Record<string, string>;

export function tribeColorMap(tribes: { name: string; color: string }[] | null | undefined): TribeColorMap {
  const map: TribeColorMap = {};
  for (const t of tribes ?? []) map[t.name] = t.color;
  return map;
}

// Falls back to a stable gray when a castaway's tribe has no color set yet.
export function colorFor(tribe: string | null | undefined, map: TribeColorMap): string | null {
  if (!tribe) return null;
  return map[tribe] ?? "#737373";
}

// Picks black or white text so a tribe chip stays readable on its color.
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#171717" : "#ffffff";
}
