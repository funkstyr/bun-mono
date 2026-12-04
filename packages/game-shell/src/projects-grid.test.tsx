import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { ProjectsGrid } from "./projects-grid";
import { renderInRouter } from "./testing/render-in-router";

afterEach(cleanup);

const hrefOf = (name: string): string | null =>
  screen.getByRole("link", { name }).getAttribute("href");

test("opens each game and tool at the path both apps mount", async () => {
  await renderInRouter(() => <ProjectsGrid />);

  expect(hrefOf("Open Tic-Tac-Toe")).toBe("/tic-tac-toe?difficulty=easy");
  expect(hrefOf("Open Royalty")).toBe("/royalty");
  expect(hrefOf("Open Workout Timer")).toBe("/timer?view=list");
  expect(hrefOf("Open Idle RPG")).toBe("/idle");
});

test("tags each card for a quick read of what it is", async () => {
  await renderInRouter(() => <ProjectsGrid />);

  expect(screen.getByRole("list", { name: "Royalty tags" }).textContent).toBe(
    "Card game4 playersSpectate",
  );
});

test("links Watch mode only when asked to (dev builds)", async () => {
  await renderInRouter(() => <ProjectsGrid showWatchMode />);

  expect(hrefOf("Watch mode")).toBe("/royalty/watch");

  cleanup();

  await renderInRouter(() => <ProjectsGrid />);

  expect(screen.queryByRole("link", { name: "Watch mode" })).toBeNull();
});
