import { parseSealedJson } from "./save-schema";
import type { SaveSnapshot } from "./save-schema";

// A deterrent, not security: the salt ships in the bundle, so a determined player
// can recompute a seal. It stops edits made by hand in DevTools. Real protection
// needs the server to own the Save (ADR 0008).
const SALT = "idle-rpg/seal/v1";

export function sealOf(snapshot: SaveSnapshot): string {
  const text = SALT + sealText(snapshot);

  return cyrb53(text, 1).toString(36) + cyrb53(text, 2).toString(36);
}

// The last Save the game sealed, or null if none is stored or it fails its seal.
export function readSealed(key: string): SaveSnapshot | null {
  const text = localStorage.getItem(key);

  if (text === null) {
    return null;
  }

  try {
    const { snapshot, seal } = parseSealedJson(text);

    return sealOf(snapshot) === seal ? snapshot : null;
  } catch {
    return null;
  }
}

export function writeSealed(key: string, snapshot: SaveSnapshot): void {
  localStorage.setItem(key, JSON.stringify({ snapshot, seal: sealOf(snapshot) }));
}

// Every field in a fixed order, so equal Saves always seal the same whatever
// order their stored objects' keys came back in.
function sealText(snapshot: SaveSnapshot): string {
  const { activeAction, stopReason } = snapshot;

  return JSON.stringify([
    snapshot.format,
    snapshot.saveId,
    snapshot.revision,
    snapshot.lastSettledAt,
    snapshot.skills.map((skill) => [skill.id, skill.xp]),
    snapshot.items.map((item) => [item.id, item.count]),
    activeAction === null
      ? null
      : [activeAction.actionId, activeAction.startedAt, activeAction.lastSettledAt],
    stopReason === null
      ? null
      : stopReason.kind === "out-of"
        ? [stopReason.kind, stopReason.item]
        : [stopReason.kind],
  ]);
}

// cyrb53: a small, fast 53-bit string hash.
function cyrb53(text: string, seed: number): number {
  let h1 = 0xde_ad_be_ef ^ seed;
  let h2 = 0x41_c6_ce_57 ^ seed;

  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);

    h1 = Math.imul(h1 ^ code, 2_654_435_761);
    h2 = Math.imul(h2 ^ code, 1_597_334_677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909);

  return 4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0);
}
