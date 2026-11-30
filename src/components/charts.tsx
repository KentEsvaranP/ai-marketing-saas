"use client";
import { useId } from "react";

/**
 * Dependency-free SVG charts for the neon dashboard (Layer 1: no heavy chart bundle).
 * All charts scale to their container (viewBox + width 100%).
 */

function path(points: [number, number][]) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function scale(data: number[], w: number, h: number, pad = 4, min?: number, max?: number): [number, number][] {
  const lo = min ?? Math.min(...data);
  const hi = max ?? Math.max(...data);
  const span = hi - lo || 1;
  return data.map((v, i) => [
    pad + (i * (w - pad * 2)) / Math.max(1, data.length - 1),
    h - pad - ((v - lo) / span) * (h - pad * 2)
  ]);
}

export function Sparkline({ data, color, height = 44 }: { data: number[]; color: string; height?: number }) {
  const id = useId().replace(/:/g, "");
  if (data.length < 2) return <div style={{ height }} />;
  const w = 160;
  const pts = scale(data, w, height);
  const line = path(pts);
  const area = `${line} L${pts[pts.length - 1][0]},${height} L${pts[0][0]},${height} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }} preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`sf${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <filter id={`sg${id}`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <path d={area} fill={`url(#sf${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" filter={`url(#sg${id})`} vectorEffect="non-scaling-stroke" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill={color} />)}
    </svg>
  );
}

export interface Series { name: string; color: string; data: number[] }

export function AreaChart({ labels, series, format = (n: number) => String(n), height = 260 }: {
  labels: string[]; series: Series[]; format?: (n: number) => string; height?: number;
}) {
  const id = useId().replace(/:/g, "");
  const w = 640, padL = 48, padR = 30, padT = 12, padB = 28;
  // Each series is scaled to its own peak so lines of different units (₹ vs visitors)
  // are both readable. The Y axis shows the FIRST series' units; others are relative.
  const maxes = series.map((s) => Math.max(1, ...s.data) * 1.1);
  const max = maxes[0] ?? 1;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const innerW = w - padL - padR, innerH = height - padT - padB;
  const xy = (i: number, v: number, n: number, m = max): [number, number] => [
    padL + (i * innerW) / Math.max(1, n - 1),
    padT + innerH - (v / m) * innerH
  ];

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label={series.map((s) => s.name).join(" and ") + " over time"}>
      <defs>
        <filter id={`ag${id}`} x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        {series.map((s, k) => (
          <linearGradient key={k} id={`af${id}${k}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={s.color} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
      {ticks.map((t, i) => {
        const y = padT + innerH - (t / max) * innerH;
        return (
          <g key={i}>
            <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#222d63" strokeDasharray="3 5" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#8792bf">{format(t)}</text>
          </g>
        );
      })}
      {labels.map((l, i) => (
        <text key={l + i} x={xy(i, 0, labels.length)[0]} y={height - 8} textAnchor="middle" fontSize="11" fill="#8792bf">{l}</text>
      ))}
      {series.map((s, k) => {
        const pts = s.data.map((v, i) => xy(i, v, s.data.length, maxes[k]));
        const line = path(pts);
        const area = `${line} L${pts[pts.length - 1][0]},${padT + innerH} L${pts[0][0]},${padT + innerH} Z`;
        return (
          <g key={s.name}>
            <path d={area} fill={`url(#af${id}${k})`} />
            <path d={line} fill="none" stroke={s.color} strokeWidth="2.5" filter={`url(#ag${id})`} />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 5 : 3.5} fill="#050920" stroke={s.color} strokeWidth="2">
                <title>{`${s.name} · ${labels[i]}: ${format(s.data[i])}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export interface Segment { label: string; value: number; color: string }

export function Donut({ segments, size = 150, center, sub }: { segments: Segment[]; size?: number; center: string; sub: string }) {
  const id = useId().replace(/:/g, "");
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={segments.map((s) => `${s.label} ${Math.round((s.value / total) * 100)}%`).join(", ")}>
      <defs>
        <filter id={`dg${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#121a42" strokeWidth="14" />
      <g transform="rotate(-90 70 70)" filter={`url(#dg${id})`}>
        {segments.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="14"
              strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offset} strokeLinecap="round" />
          );
          offset += len;
          return el;
        })}
      </g>
      <text x="70" y="70" textAnchor="middle" fontSize="22" fontWeight="700" fill="#f1f3ff">{center}</text>
      <text x="70" y="88" textAnchor="middle" fontSize="10" fill="#a7b0d8">{sub}</text>
    </svg>
  );
}
