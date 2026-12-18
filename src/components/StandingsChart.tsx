"use client";

import { useMemo, useRef, useState } from "react";

// Categorical slots in fixed order (validated palette). Colors follow the
// member (by draft order), never their rank.
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const MUTED = "#d6d3d1";

export interface ChartSeries {
  profileId: string;
  name: string;
  points: number[]; // cumulative points; index 0 = start, i = after episode i
}

const W = 360;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 34 };

export default function StandingsChart({
  series,
  currentUserId,
}: {
  series: ChartSeries[];
  currentUserId: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const episodes = series[0]?.points.length ?? 0;
  const tooMany = series.length > SERIES.length;
  const colorOf = useMemo(() => {
    const m = new Map<string, string>();
    series.forEach((s, i) => {
      m.set(s.profileId, tooMany ? (s.profileId === currentUserId ? SERIES[0] : MUTED) : SERIES[i]);
    });
    return m;
  }, [series, tooMany, currentUserId]);

  const maxY = Math.max(1, ...series.flatMap((s) => s.points));
  const niceMax = Math.ceil(maxY / 5) * 5 || 5;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (episodes <= 1 ? 0 : (i / (episodes - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / niceMax) * plotH;
  const yTicks = [0, niceMax / 2, niceMax].map((v) => Math.round(v));
  const xStep = Math.max(1, Math.ceil((episodes - 1) / 6));

  function pick(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || episodes < 2) return;
    const px = ((clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.left) / plotW) * (episodes - 1));
    setHover(Math.max(0, Math.min(episodes - 1, i)));
  }

  const hoverRows =
    hover === null
      ? []
      : [...series]
          .map((s) => ({ ...s, value: s.points[hover] }))
          .sort((a, b) => b.value - a.value);

  // Draw the current user's line last so it sits on top.
  const drawOrder = [...series].sort(
    (a, b) => Number(a.profileId === currentUserId) - Number(b.profileId === currentUserId)
  );

  return (
    <div className="space-y-3">
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto touch-pan-y select-none"
          role="img"
          aria-label="Cumulative points by episode for each league member"
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerLeave={() => setHover(null)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="#78716c">
                {t}
              </text>
            </g>
          ))}
          {Array.from({ length: episodes }, (_, i) => i)
            .filter((i) => i % xStep === 0 || i === episodes - 1)
            .map((i) => (
              <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={10} fill="#78716c">
                {i === 0 ? "Start" : `Ep ${i}`}
              </text>
            ))}

          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="#a8a29e" strokeDasharray="3 3" />
          )}

          {drawOrder.map((s) => {
            const color = colorOf.get(s.profileId)!;
            const d = s.points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
            return (
              <g key={s.profileId}>
                <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {hover !== null && (
                  <circle cx={x(hover)} cy={y(s.points[hover])} r={4} fill={color} stroke="#fff" strokeWidth={2} />
                )}
              </g>
            );
          })}
        </svg>

        {hover !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-lg border border-stone-200 bg-white/95 px-3 py-2 text-xs shadow-lg"
            style={
              x(hover) / W > 0.5
                ? { right: `${100 - (x(hover) / W) * 100 + 3}%` }
                : { left: `${(x(hover) / W) * 100 + 3}%` }
            }
          >
            <div className="font-semibold text-stone-900 mb-1">{hover === 0 ? "Start" : `After episode ${hover}`}</div>
            {hoverRows.map((r) => (
              <div key={r.profileId} className="flex items-center gap-2 text-stone-700">
                <span className="h-0.5 w-3 rounded" style={{ backgroundColor: colorOf.get(r.profileId) }} />
                <span className="flex-1 truncate">{r.name}</span>
                <span className="font-semibold tabular-nums text-stone-900">{r.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-stone-700">
        {series
          .filter((s) => !tooMany || s.profileId === currentUserId)
          .map((s) => (
            <li key={s.profileId} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded" style={{ backgroundColor: colorOf.get(s.profileId) }} />
              {s.name}
              {s.profileId === currentUserId && <span className="text-stone-400">(you)</span>}
            </li>
          ))}
        {tooMany && <li className="text-stone-400">Everyone else in gray. Tap the chart to compare.</li>}
      </ul>

      <details className="text-xs">
        <summary className="cursor-pointer text-stone-500">Show as table</summary>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left tabular-nums">
            <thead>
              <tr className="text-stone-500">
                <th className="pr-3 py-1 font-medium">Member</th>
                {Array.from({ length: episodes - 1 }, (_, i) => (
                  <th key={i} className="px-1.5 py-1 font-medium text-right">
                    Ep {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.profileId} className="border-t border-stone-100">
                  <td className="pr-3 py-1 whitespace-nowrap">{s.name}</td>
                  {s.points.slice(1).map((v, i) => (
                    <td key={i} className="px-1.5 py-1 text-right">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
