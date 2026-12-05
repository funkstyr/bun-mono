import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import type { Card, TributeState } from "../engine";
import type { ShownTribute } from "./tribute-bundle";
import { useLastTributeStep } from "./use-last-tribute-step";

const TWO_HEARTS: Card = { rank: "2", suit: "H" };
const ACE_SPADES: Card = { rank: "A", suit: "S" };

const ASKING: TributeState = {
  asker: 0,
  target: 3,
  cardsToReceive: 2,
  capRemaining: 4,
  received: [],
  missed: [],
  returned: [],
  phase: "ask",
  returnsRemaining: 2,
};

const shown = (role: ShownTribute["role"], current: TributeState): ShownTribute => ({
  role,
  current,
  askerHand: [],
  targetHand: [],
});

const HIT = shown("king", { ...ASKING, received: [TWO_HEARTS], capRemaining: 3 });

it("keeps the latest ask while the tribute is redrawn unchanged", () => {
  const { result, rerender } = renderHook(({ t }) => useLastTributeStep(t), {
    initialProps: { t: shown("king", ASKING) },
  });

  expect(result.current).toBeNull();

  rerender({ t: HIT });
  expect(result.current).toEqual({ kind: "hit", card: TWO_HEARTS, asker: 0, target: 3 });

  rerender({ t: { ...HIT } });
  expect(result.current?.kind).toBe("hit");

  rerender({ t: shown("king", { ...HIT.current, missed: [ACE_SPADES], capRemaining: 2 }) });
  expect(result.current).toEqual({ kind: "miss", card: ACE_SPADES, asker: 0, target: 3 });
});

it("forgets the King's last ask once the Queen's tribute starts", () => {
  const { result, rerender } = renderHook(({ t }) => useLastTributeStep(t), {
    initialProps: { t: shown("king", ASKING) },
  });

  rerender({ t: HIT });
  rerender({ t: shown("queen", { ...ASKING, asker: 1, target: 2 }) });

  expect(result.current).toBeNull();
});
