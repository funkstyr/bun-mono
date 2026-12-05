import { afterEach, describe, expect, it, vi } from "vitest";

import {
  canViewTransition,
  routeViewTransition,
  viewTransitionName,
  withViewTransition,
} from "./view-transition";

type StartViewTransition = (options: {
  update: () => Promise<void> | void;
  types: Array<string>;
}) => { updateCallbackDone: Promise<void> };

type FakeTransition = ReturnType<StartViewTransition>;

// Puts a fake `document.startViewTransition` on jsdom's document (which has none).
function stubStartViewTransition(start: StartViewTransition): void {
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    writable: true,
    value: start,
  });
}

function stubReducedMotion(reduce: boolean): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query === "(prefers-reduced-motion: reduce)",
      media: query,
    })),
  );
}

function fakeStart() {
  return vi.fn<StartViewTransition>(({ update }) => ({
    updateCallbackDone: Promise.resolve(update()).then(() => undefined),
  }));
}

afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  vi.unstubAllGlobals();
});

describe("withViewTransition", () => {
  it("runs the update directly when the browser has no View Transitions", async () => {
    stubReducedMotion(false);

    const update = vi.fn<() => void>();

    await withViewTransition(update);

    expect(update).toHaveBeenCalledOnce();
  });

  it("runs the update directly under reduced motion", async () => {
    stubReducedMotion(true);

    const start = fakeStart();
    stubStartViewTransition(start);

    const update = vi.fn<() => void>();

    await withViewTransition(update);

    expect(update).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it("wraps the update in a view transition otherwise", async () => {
    stubReducedMotion(false);

    const start = fakeStart();
    stubStartViewTransition(start);

    const update = vi.fn<() => void>();

    await withViewTransition(update, ["card"]);

    expect(start).toHaveBeenCalledExactlyOnceWith({ update, types: ["card"] });
    expect(update).toHaveBeenCalledOnce();
  });

  it("resolves once an async update has finished", async () => {
    stubReducedMotion(false);
    stubStartViewTransition(fakeStart());

    const done: Array<string> = [];

    await withViewTransition(async () => {
      await Promise.resolve();
      done.push("update");
    });

    expect(done).toEqual(["update"]);
  });
});

describe("withViewTransition's result", () => {
  it("is the running transition, for callers that wait on its animations", async () => {
    stubReducedMotion(false);

    const transition: FakeTransition = { updateCallbackDone: Promise.resolve() };
    stubStartViewTransition(() => transition);

    expect(await withViewTransition(() => undefined)).toBe(transition);
  });

  it("is null when the update ran directly", async () => {
    stubReducedMotion(true);

    expect(await withViewTransition(() => undefined)).toBeNull();
  });
});

describe("canViewTransition", () => {
  it("is true with the API and motion allowed", () => {
    stubReducedMotion(false);
    stubStartViewTransition(fakeStart());

    expect(canViewTransition()).toBe(true);
  });

  it("is false under reduced motion", () => {
    stubReducedMotion(true);
    stubStartViewTransition(fakeStart());

    expect(canViewTransition()).toBe(false);
  });

  it("is false without the API", () => {
    stubReducedMotion(false);

    expect(canViewTransition()).toBe(false);
  });
});

describe("routeViewTransition", () => {
  it("names a path change a route transition", () => {
    stubReducedMotion(false);
    stubStartViewTransition(fakeStart());

    expect(routeViewTransition.types({ fromLocation: "/", pathChanged: true })).toEqual(["route"]);
  });

  it("skips the transition when only the search or hash changed", () => {
    stubReducedMotion(false);
    stubStartViewTransition(fakeStart());

    expect(routeViewTransition.types({ fromLocation: "/", pathChanged: false })).toBe(false);
  });

  it("skips the first load, which has no page to move from", () => {
    stubReducedMotion(false);
    stubStartViewTransition(fakeStart());

    expect(routeViewTransition.types({ pathChanged: true })).toBe(false);
  });

  it("skips the transition under reduced motion", () => {
    stubReducedMotion(true);
    stubStartViewTransition(fakeStart());

    expect(routeViewTransition.types({ fromLocation: "/", pathChanged: true })).toBe(false);
  });
});

describe("viewTransitionName", () => {
  it("joins the kind and id", () => {
    expect(viewTransitionName("seat", 2)).toBe("seat-2");
  });

  it("escapes characters a CSS identifier can't hold by code point", () => {
    expect(viewTransitionName("card", "10♠")).toBe("card-10_2660");
    expect(viewTransitionName("card", "K:hearts")).toBe("card-K_3ahearts");
  });

  it("keeps ids that differ only in an escaped character apart", () => {
    expect(viewTransitionName("card", "10♠")).not.toBe(viewTransitionName("card", "10♥"));
    expect(viewTransitionName("card", "a_3a")).not.toBe(viewTransitionName("card", "a:"));
  });

  it("keeps two ids that differ only in case apart", () => {
    expect(viewTransitionName("card", "Ah")).not.toBe(viewTransitionName("card", "ah"));
  });
});
