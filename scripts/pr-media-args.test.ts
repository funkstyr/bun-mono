import { describe, expect, test } from "bun:test";

import { parsePrMediaArgs } from "./pr-media-args";

describe("parsePrMediaArgs", () => {
  test("captures and publishes the after set by default", () => {
    expect(parsePrMediaArgs([])).toEqual({
      command: "capture",
      label: "after",
      publish: true,
    });
  });

  test("--help (or -h) asks for the usage", () => {
    expect(parsePrMediaArgs(["--help"])).toEqual({ command: "help" });
    expect(parsePrMediaArgs(["capture", "-h"])).toEqual({ command: "help" });
  });

  test("reads the PR, the set's label and a grep", () => {
    expect(parsePrMediaArgs(["--pr", "228", "--label", "before", "--grep", "solo"])).toEqual({
      command: "capture",
      label: "before",
      publish: true,
      pr: 228,
      grep: "solo",
    });
  });

  test("accepts --name=value too", () => {
    expect(parsePrMediaArgs(["--pr=12", "--label=before"])).toMatchObject({
      pr: 12,
      label: "before",
    });
  });

  test("--no-publish only captures", () => {
    expect(parsePrMediaArgs(["--no-publish"])).toMatchObject({ publish: false });
  });

  test("delete takes one PR or every closed one", () => {
    expect(parsePrMediaArgs(["delete", "--pr", "7"])).toEqual({ command: "delete", pr: 7 });
    expect(parsePrMediaArgs(["delete", "--closed"])).toEqual({ command: "delete", closed: true });
  });

  test("delete needs to know what to delete", () => {
    expect(() => parsePrMediaArgs(["delete"])).toThrow(/--pr <N> or --closed/);
    expect(() => parsePrMediaArgs(["delete", "--pr", "7", "--closed"])).toThrow(/not both/);
  });

  test("a PR number must be a positive integer", () => {
    for (const bad of ["0", "-3", "1.5", "abc", ""]) {
      expect(() => parsePrMediaArgs(["--pr", bad])).toThrow(/--pr/);
    }
  });

  test("a label must be a short lowercase slug, since it names a folder", () => {
    expect(() => parsePrMediaArgs(["--label", "Before"])).toThrow(/--label/);
    expect(() => parsePrMediaArgs(["--label", "../x"])).toThrow(/--label/);
  });

  test("an option with no value is an error", () => {
    expect(() => parsePrMediaArgs(["--pr"])).toThrow(/--pr needs a value/);
  });

  test("an unknown option or command is an error", () => {
    expect(() => parsePrMediaArgs(["--frobnicate"])).toThrow(/Unknown/);
    expect(() => parsePrMediaArgs(["publish"])).toThrow(/Unknown/);
  });

  test("capture options don't apply to delete", () => {
    expect(() => parsePrMediaArgs(["delete", "--pr", "7", "--grep", "x"])).toThrow(/--grep/);
  });
});
