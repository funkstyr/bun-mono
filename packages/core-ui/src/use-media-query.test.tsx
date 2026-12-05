import { renderToString } from "react-dom/server";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { useMediaQuery } from "./use-media-query";

type MediaList = EventTarget & { matches: boolean; media: string };

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

function Probe() {
  return <span>{useMediaQuery("(max-width: 639.98px)") ? "narrow" : "wide"}</span>;
}

// A matchMedia whose one query can be flipped, firing `change` like a resize would.
function fakeMedia(initial: boolean) {
  const list: MediaList = Object.assign(new EventTarget(), { matches: initial, media: "" });

  vi.stubGlobal(
    "matchMedia",
    vi.fn<(media: string) => MediaList>((media) => Object.assign(list, { media })),
  );

  return (matches: boolean) => {
    list.matches = matches;
    list.dispatchEvent(new Event("change"));
  };
}

test("it reads the query and follows its changes", () => {
  const flip = fakeMedia(true);

  const { result } = renderHook(() => useMediaQuery("(max-width: 639.98px)"));

  expect(result.current).toBe(true);

  act(() => {
    flip(false);
  });

  expect(result.current).toBe(false);
});

test("it's false on the server, so the first client render matches the server's HTML", () => {
  fakeMedia(true);

  expect(renderToString(<Probe />)).toContain("wide");
});
