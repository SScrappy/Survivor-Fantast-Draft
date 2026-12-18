import { textOn } from "@/lib/tribes";

export default function TribeChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="inline-flex items-center text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full"
      style={{ backgroundColor: color, color: textOn(color) }}
    >
      {name}
    </span>
  );
}
