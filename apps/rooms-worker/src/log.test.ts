import { afterEach, describe, expect, it, vi } from "vitest";

import { logEvent } from "./log";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("logEvent", () => {
  it("logs one object with the event name and its fields", () => {
    const info = vi.spyOn(console, "log").mockImplementation(() => {});

    logEvent("room_founded", { slug: "abc", kind: "royalty" });

    expect(info).toHaveBeenCalledWith({ event: "room_founded", slug: "abc", kind: "royalty" });
  });

  it("uses the console method for its level", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    logEvent("lobby_full", { slug: "abc" }, "warn");
    logEvent("archive_write_failed", { slug: "abc" }, "error");

    expect(warn).toHaveBeenCalledWith({ event: "lobby_full", slug: "abc" });
    expect(error).toHaveBeenCalledWith({ event: "archive_write_failed", slug: "abc" });
  });
});
