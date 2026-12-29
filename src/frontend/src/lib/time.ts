const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Compact relative time: "now", "5m", "3h", "2d", "Mar 4". */
export function shortAgo(ms: number, now = Date.now()): string {
  const d = now - ms;
  if (d < MIN) return "now";
  if (d < HOUR) return `${Math.floor(d / MIN)}m`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h`;
  if (d < 7 * DAY) return `${Math.floor(d / DAY)}d`;
  const date = new Date(ms);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "2-digit" }) });
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

/** Long relative time: "just now", "3 hours ago", "yesterday". */
export function ago(ms: number, now = Date.now()): string {
  const d = ms - now;
  const a = Math.abs(d);
  if (a < MIN) return "just now";
  if (a < HOUR) return rtf.format(Math.round(d / MIN), "minute");
  if (a < DAY) return rtf.format(Math.round(d / HOUR), "hour");
  if (a < 30 * DAY) return rtf.format(Math.round(d / DAY), "day");
  if (a < 365 * DAY) return rtf.format(Math.round(d / (30 * DAY)), "month");
  return rtf.format(Math.round(d / (365 * DAY)), "year");
}

/** Time since a moment, without "ago": "6 days". */
export function duration(ms: number, now = Date.now()): string {
  const d = Math.max(0, now - ms);
  const [n, unit] =
    d < HOUR ? [Math.max(1, Math.floor(d / MIN)), "minute"] : d < DAY ? [Math.floor(d / HOUR), "hour"] : [Math.floor(d / DAY), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

export function absolute(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Time of day in the zone of the reader: "1:00 AM". */
export function timeOfDay(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** Label for a UTC day bucket (the backend buckets submissions by UTC day). */
export function dayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}
