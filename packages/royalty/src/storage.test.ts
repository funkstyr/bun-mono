import { beforeEach, describe, expect, it } from "vitest";

import { applyPlay, dealGame } from "./engine";
import type { GameState, Hand, Seat } from "./engine";
import { emptyLifetime } from "./lifetime";
import {
  createRoyaltyStore,
  emptyStorage,
  load,
  save,
  SESSION_STORAGE_KEY,
  STORAGE_KEY,
} from "./storage";
import type { RoyaltyStorage } from "./storage";

function freshSession(): RoyaltyStorage["currentSession"] {
  const seed = 12_345;
  const game: GameState = dealGame(seed, "three-of-clubs-holder");

  // Make passedThisTrick non-empty to validate Set serialization.
  const withPass: GameState = {
    ...game,
    trick: { ...game.trick, passedThisTrick: new Set<Seat>([1]) },
  };

  return {
    humanSeat: 2,
    seed,
    game: withPass,
    tribute: null,
    titlesFromLastGame: null,
    gameCount: 3,
    sessionRoleCounts: { king: 1, queen: 0, third: 1, joker: 1 },
    strategies: { 0: "easy", 1: "easy", 2: null, 3: "easy" },
  };
}

describe("storage load/save", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns empty storage when no blob is present", () => {
    expect(load()).toEqual(emptyStorage());
  });

  it("returns empty storage when blob is unparseable", () => {
    window.localStorage.setItem(STORAGE_KEY, "{not json");
    expect(load()).toEqual(emptyStorage());
  });

  it("returns empty storage on schemaVersion mismatch", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 99, currentSession: null, lifetime: emptyLifetime() }),
    );
    expect(load()).toEqual(emptyStorage());
  });

  it("returns empty storage when schemaVersion is missing", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ currentSession: null, lifetime: emptyLifetime() }),
    );
    expect(load()).toEqual(emptyStorage());
  });

  it("round-trips a session's play log", () => {
    const seed = 12_345;
    const dealt: GameState = dealGame(seed, "three-of-clubs-holder");
    const firstCard = dealt.players[dealt.turn].hand[0]!;
    const hand: Hand = { type: "single", cards: [firstCard] };
    const afterPlay = applyPlay(dealt, dealt.turn, { kind: "play", hand });
    expect(afterPlay.log).toHaveLength(1);

    const session = {
      humanSeat: dealt.turn,
      seed,
      game: afterPlay,
      tribute: null,
      titlesFromLastGame: null,
      gameCount: 1,
      sessionRoleCounts: { king: 0, queen: 0, third: 0, joker: 0 },
      strategies: {
        0: "easy" as const,
        1: "easy" as const,
        2: "easy" as const,
        3: "easy" as const,
      },
    };

    save({ schemaVersion: 1, currentSession: session, lifetime: emptyLifetime() });

    const loaded = load();
    expect(loaded.currentSession?.game.log).toEqual(afterPlay.log);
  });

  it("drops a pre-feature session (no strategies field) and preserves lifetime", () => {
    const seed = 12_345;
    const game = dealGame(seed, "three-of-clubs-holder");

    const preFeatureSession = {
      humanSeat: 2,
      seed,
      game: {
        ...game,
        trick: {
          top: game.trick.top,
          lastPlayer: game.trick.lastPlayer,
          passedThisTrick: Array.from(game.trick.passedThisTrick),
        },
      },
      tribute: null,
      titlesFromLastGame: null,
      gameCount: 3,
      sessionRoleCounts: { king: 1, queen: 0, third: 1, joker: 1 },
    };

    const lifetime = {
      ...emptyLifetime(),
      gamesPlayed: 9,
      kings: 4,
      longestKingStreak: 3,
    };

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        currentSession: preFeatureSession,
        lifetime,
      }),
    );

    const loaded = load();

    expect(loaded.currentSession).toBeNull();
    expect(loaded.lifetime.gamesPlayed).toBe(9);
    expect(loaded.lifetime.kings).toBe(4);
    expect(loaded.lifetime.longestKingStreak).toBe(3);
  });

  it("round-trips a session with non-empty passedThisTrick set", () => {
    const session = freshSession();

    const stored: RoyaltyStorage = {
      schemaVersion: 1,
      currentSession: session,
      lifetime: emptyLifetime(),
    };

    save(stored);
    const loaded = load();

    expect(loaded.schemaVersion).toBe(1);
    expect(loaded.currentSession?.humanSeat).toBe(session!.humanSeat);
    expect(loaded.currentSession?.seed).toBe(session!.seed);
    expect(loaded.currentSession?.gameCount).toBe(session!.gameCount);
    expect(loaded.currentSession?.sessionRoleCounts).toEqual(session!.sessionRoleCounts);
    expect(
      Array.from(loaded.currentSession!.game.trick.passedThisTrick).toSorted((a, b) => a - b),
    ).toEqual([1]);
    expect(loaded.currentSession?.game.players[0].hand).toEqual(session!.game.players[0].hand);
  });
});

// The blob `royalty:v1` held before the collections, as the old `save` wrote it:
// the Session's passedThisTrick Set stored as an array.
function legacyBlob(lifetime: Record<string, number | string>): string {
  const session = freshSession()!;

  return JSON.stringify({
    schemaVersion: 1,
    currentSession: {
      ...session,
      game: { ...session.game, trick: { ...session.game.trick, passedThisTrick: [1] } },
    },
    lifetime,
  });
}

const playedLifetime = { ...emptyLifetime(), gamesPlayed: 12, kings: 5, currentKingStreak: 2 };

describe("migration from royalty:v1", () => {
  it("moves the Session and lifetime into the collections and removes the old key", () => {
    window.localStorage.setItem(STORAGE_KEY, legacyBlob(playedLifetime));

    const loaded = load();

    expect(loaded.lifetime).toEqual(playedLifetime);
    expect(loaded.currentSession?.gameCount).toBe(3);
    expect(Array.from(loaded.currentSession!.game.trick.passedThisTrick)).toEqual([1]);
    expect(loaded.currentSession?.game.players).toEqual(freshSession()!.game.players);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("the migrated save is still there on the next load", () => {
    window.localStorage.setItem(STORAGE_KEY, legacyBlob(playedLifetime));

    load();

    const reloaded = createRoyaltyStore(window.localStorage);

    expect(reloaded.lifetime.toArray).toMatchObject([{ id: "lifetime", ...playedLifetime }]);
    expect(reloaded.session.size).toBe(1);
  });

  it("keeps the good lifetime fields of a blob with broken or missing ones", () => {
    window.localStorage.setItem(STORAGE_KEY, legacyBlob({ gamesPlayed: 4, kings: "lots" }));

    expect(load().lifetime).toEqual({ ...emptyLifetime(), gamesPlayed: 4 });
  });

  it("drops a corrupt Session but keeps lifetime", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 1, currentSession: { game: "?" }, lifetime: playedLifetime }),
    );

    expect(load()).toEqual({ ...emptyStorage(), lifetime: playedLifetime });
  });

  it("removes an old-version blob without loading it", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: 0, currentSession: null, lifetime: playedLifetime }),
    );

    expect(load()).toEqual(emptyStorage());
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe("collections", () => {
  it("a Session mid-Tribute, with titles and a played hand, survives a reload", () => {
    const dealt = dealGame(7, "three-of-clubs-holder");
    const lead = dealt.players[dealt.turn].hand[0]!;

    const played = applyPlay(dealt, dealt.turn, {
      kind: "play",
      hand: { type: "single", cards: [lead] },
    });

    const ask = {
      asker: 0 as const,
      target: 3 as const,
      cardsToReceive: 2,
      capRemaining: 1,
      received: [lead],
      missed: [{ rank: "2" as const, suit: "H" as const }],
      returned: [],
      phase: "ask" as const,
      returnsRemaining: 2,
    };

    const session = {
      ...freshSession()!,
      game: played,
      tribute: { king: ask, queen: { ...ask, asker: 1 as const }, fresh: dealt, freshSeed: 8 },
      titlesFromLastGame: { 0: "king", 1: "queen", 2: "third", 3: "joker" } as const,
    };

    save({ schemaVersion: 1, currentSession: session, lifetime: emptyLifetime() });

    const reloaded = createRoyaltyStore(window.localStorage);

    expect(reloaded.session.size).toBe(1);
    expect(load().currentSession).toEqual(session);
  });

  it("saving a null Session removes the stored one", () => {
    save({ schemaVersion: 1, currentSession: freshSession(), lifetime: emptyLifetime() });

    save({ schemaVersion: 1, currentSession: null, lifetime: emptyLifetime() });

    expect(load().currentSession).toBeNull();
  });

  it("a stored Session edited into an impossible shape loads as no Session, lifetime kept", () => {
    save({ schemaVersion: 1, currentSession: freshSession(), lifetime: playedLifetime });

    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY) ?? "";

    expect(raw).toContain('"turn":');

    window.localStorage.setItem(SESSION_STORAGE_KEY, raw.replace('"turn":', '"turn":9,"was":'));

    const reloaded = createRoyaltyStore(window.localStorage);

    expect(reloaded.session.size).toBe(0);
    expect(reloaded.lifetime.toArray).toMatchObject([{ id: "lifetime", ...playedLifetime }]);
  });
});
