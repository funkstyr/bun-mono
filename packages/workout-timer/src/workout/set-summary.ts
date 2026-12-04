import { formatMmSs } from "../format";
import type { SavedSet } from "../schemas";

// One line describing a set wherever it's listed: "8 rounds · 0:20 active / 0:10 rest".
export function setSummary(set: SavedSet): string {
  const { rounds, activeSec, restSec } = set.config;
  const roundsLabel = `${rounds} round${rounds === 1 ? "" : "s"}`;

  return `${roundsLabel} · ${formatMmSs(activeSec)} active / ${formatMmSs(restSec)} rest`;
}
