import type { Hand, HandType } from "../engine";

// The Hand type in the words the rest of the Table uses (Quick select, "Beat Doubles …", the
// play log), short enough for a phone's dock: a run's length is on the lifted cards.
const PLAY_WORD: Record<HandType, string> = {
  single: "single",
  pair: "doubles",
  triple: "triples",
  bomb: "quads",
  straight: "run",
  "doubles-straight": "doubles run",
};

// What the Play button says it will play: the selection's Hand type ("Play doubles"), or "Play
// cards" while the selection makes no Hand. Never just "Play": that is a word-subset of "Play
// log", which an agent would then confuse it with.
export function playLabel(candidate: Hand | null): string {
  return candidate === null ? "Play cards" : `Play ${PLAY_WORD[candidate.type]}`;
}
