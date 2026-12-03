const DAY_MS = 86_400_000;
const MAX_DAYS = 366;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// Each UTC day from `from` to `to` (YYYY-MM-DD, inclusive) as the archive's
// `YYYY/MM/DD` key path. Empty for a bad date or a backwards range.
export function archiveDays(from: string, to: string): Array<string> {
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to)) {
    return [];
  }

  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  const days: Array<string> = [];

  for (let at = start; at <= end && days.length < MAX_DAYS; at += DAY_MS) {
    days.push(new Date(at).toISOString().slice(0, 10).replaceAll("-", "/"));
  }

  return days;
}
