import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import { TicTacToeRoom } from "./tic-tac-toe-room";

const agent = createAgent();

afterEach(cleanup);

function snap(overrides: Partial<StateSnapshotPayload> = {}): StateSnapshotPayload {
  return {
    gameNumber: 1,
    board: [null, null, null, null, "X", null, null, null, null],
    status: { kind: "playing", turn: "O" },
    players: { X: "alice", O: "bob" },
    mySide: "O",
    ...overrides,
  };
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

function noop(): void {}

test("an agent presses a cell and the room receives that move", async () => {
  const onMove = vi.fn<(cell: number) => void>();

  render(<TicTacToeRoom snapshot={snap()} connection="open" onMove={onMove} onRematch={noop} />);

  await settle();

  const result = await agent.act({ steps: [{ ref: "Cell 1, empty", action: "press" }] });

  expect(result.error?.message).toBeUndefined();
  expect(onMove.mock.calls).toEqual([[0]]);
});

test("an agent asks for a rematch once the game is decided", async () => {
  const onRematch = vi.fn<() => void>();
  const won = snap({ status: { kind: "won", winner: "X", line: [2, 4, 6] } });

  render(<TicTacToeRoom snapshot={won} connection="open" onMove={noop} onRematch={onRematch} />);

  await settle();

  const result = await agent.act({ steps: [{ ref: "Rematch", action: "press" }] });

  expect(result.error?.message).toBeUndefined();
  expect(onRematch).toHaveBeenCalledTimes(1);
});
