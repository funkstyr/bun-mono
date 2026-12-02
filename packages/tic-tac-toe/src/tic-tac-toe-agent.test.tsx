import { useState } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import type { Difficulty } from "./engine";
import { TicTacToeApp } from "./tic-tac-toe-app";

const agent = createAgent();

afterEach(cleanup);

function Harness() {
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");

  return <TicTacToeApp difficulty={difficulty} onDifficultyChange={setDifficulty} />;
}

async function settle(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
}

function entry(label: string) {
  return agent.snapshot().find((e) => e.label === label);
}

function cellLabels() {
  return agent
    .snapshot()
    .filter((e) => e.label?.startsWith("Cell "))
    .map((e) => e.label);
}

test("an agent picks the difficulty and its side", async () => {
  render(<Harness />);

  await settle();

  const result = await agent.act({
    steps: [
      { ref: "Difficulty", action: "setValue", args: ["hard"] },
      { ref: "Side", action: "setValue", args: ["O"] },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect([entry("Difficulty")?.value, entry("Side")?.value]).toEqual(["hard", "O"]);
});

test("an agent reads the board from the cells and plays a move", async () => {
  render(<Harness />);

  await settle();

  expect(cellLabels()).toHaveLength(9);

  const result = await agent.act({ steps: [{ ref: "Cell 5, empty", action: "press" }] });

  expect(result.error?.message).toBeUndefined();

  await settle(1000);

  const labels = cellLabels();

  expect(labels).toContain("Cell 5, X");
  expect(labels.filter((label) => label?.endsWith(", O"))).toHaveLength(1);
});
