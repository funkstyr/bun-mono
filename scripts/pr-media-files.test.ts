import { describe, expect, test } from "bun:test";

import {
  closedFolders,
  ffmpegMissing,
  gifArgs,
  groupMedia,
  mediaFolder,
  oversized,
  prOfFolder,
  rawUrl,
  stepTitle,
} from "./pr-media-files";

describe("mediaFolder", () => {
  test("is one folder per PR, one subfolder per labelled set", () => {
    expect(mediaFolder(229, "before")).toBe("pr-229/before");
  });
});

describe("prOfFolder", () => {
  test("reads the PR number back from a top-level folder", () => {
    expect(prOfFolder("pr-229")).toBe(229);
  });

  test("ignores anything else on the branch", () => {
    expect(prOfFolder("README.md")).toBeUndefined();
    expect(prOfFolder("pr-x")).toBeUndefined();
    expect(prOfFolder("pr-12/after")).toBeUndefined();
  });
});

describe("rawUrl", () => {
  test("pins the file to a commit, so a rerun can't show a stale cached image", () => {
    expect(rawUrl("acme/projects", "abc123", "pr-1/after/light/solo/01-deal.png")).toBe(
      "https://raw.githubusercontent.com/acme/projects/abc123/pr-1/after/light/solo/01-deal.png",
    );
  });

  test("escapes each path segment but keeps the slashes", () => {
    expect(rawUrl("a/b", "s", "pr-1/x y/#1.png")).toBe(
      "https://raw.githubusercontent.com/a/b/s/pr-1/x%20y/%231.png",
    );
  });
});

describe("stepTitle", () => {
  test("drops the order prefix and reads as a sentence", () => {
    expect(stepTitle("02-card-selected")).toBe("Card selected");
    expect(stepTitle("lobby")).toBe("Lobby");
  });
});

describe("groupMedia", () => {
  const files = [
    "dark/royalty-solo/01-deal.png",
    "light/royalty-solo/02-card-selected.png",
    "light/royalty-solo/01-deal.png",
    "dark/royalty-solo/02-card-selected.png",
    "light/royalty-solo.gif",
    "light/royalty-solo.webm",
    "dark/royalty-solo.webm",
    "light/royalty-room/01-lobby.png",
    "notes.txt",
    "sepia/royalty-solo/01-deal.png",
  ];

  test("groups steps by flow, in step order, light and dark side by side", () => {
    const [room, solo] = groupMedia(files);

    expect(solo?.name).toBe("royalty-solo");
    expect(solo?.steps).toEqual([
      {
        name: "01-deal",
        light: "light/royalty-solo/01-deal.png",
        dark: "dark/royalty-solo/01-deal.png",
      },
      {
        name: "02-card-selected",
        light: "light/royalty-solo/02-card-selected.png",
        dark: "dark/royalty-solo/02-card-selected.png",
      },
    ]);

    expect(room?.steps).toEqual([{ name: "01-lobby", light: "light/royalty-room/01-lobby.png" }]);
  });

  test("attaches each scheme's GIF and recording to its flow", () => {
    const solo = groupMedia(files).find((flow) => flow.name === "royalty-solo");

    expect(solo?.gif).toEqual({ light: "light/royalty-solo.gif" });
    expect(solo?.video).toEqual({
      light: "light/royalty-solo.webm",
      dark: "dark/royalty-solo.webm",
    });
  });

  test("ignores files outside the light/dark layout", () => {
    const names = groupMedia(files).map((flow) => flow.name);

    expect(names).toEqual(["royalty-room", "royalty-solo"]);
  });
});

describe("gifArgs", () => {
  test("makes a palette GIF at a capped frame rate and width", () => {
    const args = gifArgs("in.webm", "out.gif");

    expect(args[0]).toBe("-y");
    expect(args).toContain("in.webm");
    expect(args.at(-1)).toBe("out.gif");
    expect(args.join(" ")).toMatch(/fps=8,scale=320:-1.*palettegen.*paletteuse/);
  });
});

describe("oversized", () => {
  test("is nothing under the cap", () => {
    expect(oversized([{ path: "a", bytes: 10 }], 20)).toBeUndefined();
  });

  test("names the total and the biggest files over the cap", () => {
    const message = oversized(
      [
        { path: "small.png", bytes: 1_000_000 },
        { path: "big.gif", bytes: 30_000_000 },
      ],
      25_000_000,
    );

    expect(message).toMatch(/31\.0 MB/);
    expect(message).toMatch(/25\.0 MB/);
    expect(message?.indexOf("big.gif")).toBeLessThan(message?.indexOf("small.png") ?? 0);
  });
});

describe("closedFolders", () => {
  test("keeps only the folders whose PR or issue is closed or merged", () => {
    const states = new Map([
      [1, "closed"],
      [2, "open"],
    ] as const);

    expect(closedFolders(["pr-1", "pr-2", "pr-3", "README.md"], states)).toEqual(["pr-1"]);
  });
});

describe("ffmpegMissing", () => {
  test("says screenshots still work and how to install ffmpeg here", () => {
    const message = ffmpegMissing("darwin");

    expect(message).toMatch(/screenshots/);
    expect(message).toMatch(/no GIFs/);
    expect(message).toContain("brew install ffmpeg");
  });

  test("points anywhere else at ffmpeg's downloads", () => {
    expect(ffmpegMissing("aix")).toContain("https://ffmpeg.org/download.html");
  });
});
