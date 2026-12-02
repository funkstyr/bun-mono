export function formatSeconds(ms: number): string {
  const seconds = ms / 1000;

  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`;
}

const XP_FORMAT = new Intl.NumberFormat("en-US");

export function formatXp(xp: number): string {
  return XP_FORMAT.format(xp);
}
