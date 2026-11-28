'use client';
import { useState } from 'react';

type Pt = { label: string; count: number };

export function AreaChart({ data }: { data: Pt[] }) {
  const W = 600, H = 240, P = { l: 34, r: 14, t: 18, b: 28 };
  const peak = Math.max(0, ...data.map((d) => d.count));
  const top = Math.max(4, Math.ceil(peak / 4) * 4);
  const n = data.length;
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, n - 1);
  const y = (v: number) => P.t + (1 - v / top) * (H - P.t - P.b);
  const pts = data.map((d, i) => [x(i), y(d.count)] as const);

  let line = pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1][0] + pts[i][0]) / 2;
    line += ` C${mx},${pts[i - 1][1]} ${mx},${pts[i][1]} ${pts[i][0]},${pts[i][1]}`;
  }
  const area = pts.length ? `${line} L${pts[n - 1][0]},${y(0)} L${pts[0][0]},${y(0)} Z` : '';

  const peakIdx = data.reduce((best, d, i) => (d.count > data[best].count ? i : best), 0);
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? peakIdx;
  const tip = data[active] ? `${data[active].label} — ${data[active].count} jobs` : '';
  const tipW = tip.length * 6.6 + 24;
  const tx = Math.min(Math.max(pts[active]?.[0] ?? 0, P.l + tipW / 2), W - P.r - tipW / 2);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Jobs found per day over the last 14 days"
      onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * W;
        setHover(Math.max(0, Math.min(n - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (n - 1)))));
      }}>
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8B6CEF" stopOpacity="0.75" /><stop offset="100%" stopColor="#8B6CEF" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={P.l} x2={W - P.r} y1={y(top * f)} y2={y(top * f)} stroke="#8B6CEF" strokeOpacity="0.25" strokeDasharray="4 5" />
          <text x={P.l - 8} y={y(top * f) + 4} textAnchor="end" fontSize="11" fontWeight="600" fill="#4B4780">{Math.round(top * f)}</text>
        </g>
      ))}
      {data.map((d, i) => i % 3 === 0 && (
        <text key={d.label} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="#4B4780">{d.label}</text>
      ))}
      <path d={area} fill="url(#areaFill)" />
      <path d={line} fill="none" stroke="#6D4DDB" strokeWidth="3.5" strokeLinecap="round" />
      {pts[active] && (
        <g>
          <rect x={tx - tipW / 2} y={Math.max(2, pts[active][1] - 44)} width={tipW} height="28" rx="12" fill="#FF7B6B" />
          <text x={tx} y={Math.max(2, pts[active][1] - 44) + 18} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{tip}</text>
          <circle cx={pts[active][0]} cy={pts[active][1]} r="7" fill="#FF7B6B" stroke="#fff" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

export type Slice = { label: string; value: number; color: string };

export function Donut({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const r = 66, c = 2 * Math.PI * r, gap = total > 0 && slices.filter((s) => s.value).length > 1 ? 7 : 0;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-around">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 180 180" className="h-full w-full -rotate-90" role="img" aria-label="Jobs by status">
          <circle cx="90" cy="90" r={r} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="30" />
          {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
            const len = (s.value / total) * c;
            const el = <circle key={s.label} cx="90" cy="90" r={r} fill="none" stroke={s.color} strokeWidth="30" strokeLinecap="round"
              strokeDasharray={`${Math.max(1, len - gap)} ${c}`} strokeDashoffset={-offset} />;
            offset += len;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold">{total}</span><span className="text-xs font-bold text-ink-soft">Total jobs</span>
        </div>
      </div>
      <ul className="w-full max-w-[220px] space-y-2.5">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between text-sm font-semibold">
            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: s.color }} />{s.label}</span>
            <span className="text-ink-soft">{total ? Math.round((s.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
