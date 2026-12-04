import { describe, expect, it } from "vitest";

import type { RateLimit } from "@projects/room-protocol/room-kind";

import { createSendRateLimitState, rateLimitRejection } from "./send-rate-limit";

const moves: RateLimit = {
  intentKinds: ["royalty.play_hand", "royalty.pass"],
  count: 3,
  windowMs: 10_000,
  reason: "rate_limit_game_action",
};

const asks: RateLimit = {
  intentKinds: ["royalty.tribute_ask"],
  count: 1,
  windowMs: 10_000,
  reason: "rate_limit_tribute",
};

describe("rateLimitRejection", () => {
  it("refuses the intent past its budget with the budget's reason", () => {
    const state = createSendRateLimitState();

    const sent = ["royalty.pass", "royalty.play_hand", "royalty.pass", "royalty.pass"] as const;
    const results = sent.map((kind) => rateLimitRejection([moves], state, kind, "u1", 0));

    expect(results).toEqual([null, null, null, "rate_limit_game_action"]);
  });

  it("frees the budget once the window has rolled past the oldest send", () => {
    const state = createSendRateLimitState();

    for (const at of [0, 1, 2]) {
      rateLimitRejection([moves], state, "royalty.pass", "u1", at);
    }

    expect(rateLimitRejection([moves], state, "royalty.pass", "u1", 9999)).toBe(
      "rate_limit_game_action",
    );
    expect(rateLimitRejection([moves], state, "royalty.pass", "u1", 10_000)).toBeNull();
  });

  it("keeps each budget and each Member separate", () => {
    const state = createSendRateLimitState();

    expect(rateLimitRejection([moves, asks], state, "royalty.tribute_ask", "u1", 0)).toBeNull();
    expect(rateLimitRejection([moves, asks], state, "royalty.tribute_ask", "u1", 0)).toBe(
      "rate_limit_tribute",
    );
    expect(rateLimitRejection([moves, asks], state, "royalty.pass", "u1", 0)).toBeNull();
    expect(rateLimitRejection([moves, asks], state, "royalty.tribute_ask", "u2", 0)).toBeNull();
  });

  it("never limits an intent no budget names", () => {
    const state = createSendRateLimitState();

    const results = Array.from({ length: 10 }, () =>
      rateLimitRejection([asks], state, "royalty.claim_seat", "u1", 0),
    );

    expect(results.every((r) => r === null)).toBe(true);
  });
});
