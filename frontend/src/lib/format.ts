export function timeAgo(iso: string | null | undefined) {
  if (!iso) return 'never';
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); return `${d}d ago`;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export function salary(min: number | null, max: number | null) {
  if (!min && !max) return null;
  const a = min ? compact.format(min) : '';
  const b = max && max !== min ? compact.format(max) : '';
  return `${a}${a && b ? ' – ' : ''}${b} / yr`;
}

const SOURCE_NAMES: Record<string, string> = { adzuna: 'Adzuna', jooble: 'Jooble', arbeitnow: 'Arbeitnow', remotive: 'Remotive', ai: 'AI web search' };
export const sourceLabel = (s: string) => `via ${SOURCE_NAMES[s] ?? s}`;
