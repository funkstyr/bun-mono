import { useMemo, useState } from "react";
import type { JSX, ReactNode } from "react";

import { GameHeader } from "@projects/core-ui/game-header";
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
    <>
      <GameHeader title="Tic-tac-toe" className="max-w-md" />

      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6 px-4 pt-4 pb-8 sm:pt-6">
        <div className="flex flex-wrap items-end justify-center gap-x-6 gap-y-3">
          <Setting label="Difficulty">
            <DifficultySelector value={difficulty} onChange={onDifficultyChange} />
          </Setting>

          <Setting label="Play as">
            <SideSelector value={playerSide} onChange={setChosenSide} />
          </Setting>
        </div>

        <Game key={`${difficulty}-${playerSide}`} difficulty={difficulty} playerSide={playerSide} />
      </div>
    </>
  );
}

// A visible caption over a control; the control carries its own accessible name.
function Setting({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span aria-hidden="true" className="text-muted-foreground text-xs font-medium">
        {label}
      </span>

      {children}
    </div>
  );
}
