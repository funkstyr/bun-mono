import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { eventsOfKind, makeConnection } from "./_room-actor-test-utils";
import { createTestDb, seedRoom, seedUser } from "./_test-utils";
import type { TestDb } from "./_test-utils";
import {
  getOrCreateActorBySlug,
  renameMemberEverywhere,
  resetRegistryForTests,
} from "./room-registry";

let testDb: TestDb;

beforeEach(async () => {
  testDb = await createTestDb();
  resetRegistryForTests();
  await seedUser(testDb, "alice", "Alice");
  await seedRoom(testDb, "room-1", "abc", "alice");
});

afterEach(() => {
  resetRegistryForTests();
});

describe("getOrCreateActorBySlug", () => {
  it("reads a Room's row once, then serves the resident actor from memory", async () => {
    const select = vi.spyOn(testDb, "select");

    const first = await getOrCreateActorBySlug("abc", { db: testDb });
    const second = await getOrCreateActorBySlug("abc", { db: testDb });

    expect(second?.actor).toBe(first?.actor);
    expect(second?.row).toEqual(first?.row);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("keeps looking up a slug that has no Room", async () => {
    const select = vi.spyOn(testDb, "select");

    expect(await getOrCreateActorBySlug("nope", { db: testDb })).toBeNull();
    expect(await getOrCreateActorBySlug("nope", { db: testDb })).toBeNull();
    expect(select).toHaveBeenCalledTimes(2);
  });
});

describe("renameMemberEverywhere", () => {
  it("tells every resident Room the Member is in", async () => {
    await seedRoom(testDb, "room-2", "def", "alice");

    const first = await getOrCreateActorBySlug("abc", { db: testDb });
    const second = await getOrCreateActorBySlug("def", { db: testDb });
    const inFirst = makeConnection("c-1", "alice");
    const inSecond = makeConnection("c-2", "alice");

    await first?.actor.attach(inFirst);
    await second?.actor.attach(inSecond);

    renameMemberEverywhere("alice", "Alicia");

    expect(eventsOfKind(inFirst, "room.member_renamed")).toHaveLength(1);
    expect(eventsOfKind(inSecond, "room.member_renamed")).toHaveLength(1);
  });
});
