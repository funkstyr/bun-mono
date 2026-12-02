import { useMemo, useState } from "react";
import type { JSX } from "react";

import { useIsClient } from "@projects/core-ui/use-is-client";

import { DifficultySelector } from "./difficulty-selector";
import type { Difficulty, Side } from "./engine";
import { Game } from "./game";
import { SideSelector } from "./side-selector";
import { readLastUsedSide } from "./storage";

export type TicTacToeAppProps = {
  difficulty: Difficulty;
  onDifficultyChange?: (next: Difficulty) => void;
};

export function TicTacToeApp({ difficulty, onDifficultyChange }: TicTacToeAppProps): JSX.Element {
  const isClient = useIsClient();

  // localStorage is unavailable during SSR/hydration, so the stored side is
  // read once the client snapshot is live; an explicit pick overrides it.
  const storedSide = useMemo<Side>(() => (isClient ? readLastUsedSide() : "X"), [isClient]);

  const [chosenSide, setChosenSide] = useState<Side | null>(null);

  const playerSide = chosenSide ?? storedSide;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Tic-tac-toe</h1>

      <DifficultySelector value={difficulty} onChange={onDifficultyChange} />

      <SideSelector value={playerSide} onChange={setChosenSide} />

      <Game key={`${difficulty}-${playerSide}`} difficulty={difficulty} playerSide={playerSide} />
    </div>
  );
}
