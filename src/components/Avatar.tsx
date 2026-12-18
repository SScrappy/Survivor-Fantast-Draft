import { textOn } from "@/lib/tribes";

function initials(name: string) {
  const parts = name.replace(/".*?"/g, "").trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// Castaway headshot; falls back to initials on the tribe color.
export default function Avatar({
  name,
  photoUrl,
  color,
  size = 40,
  out = false,
}: {
  name: string;
  photoUrl: string | null | undefined;
  color?: string | null;
  size?: number;
  out?: boolean;
}) {
  const bg = color ?? "#a8a29e";
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${
        out ? "grayscale opacity-60" : ""
      }`}
      style={{
        width: size,
        height: size,
        backgroundColor: bg,
        color: textOn(bg),
        boxShadow: color ? `0 0 0 2px ${color}` : undefined,
        fontSize: Math.round(size * 0.36),
      }}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="font-bold">{initials(name)}</span>
      )}
    </span>
  );
}
