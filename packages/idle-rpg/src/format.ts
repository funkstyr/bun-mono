export function formatSeconds(ms: number): string {
  const seconds = ms / 1000;

  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`;
}
