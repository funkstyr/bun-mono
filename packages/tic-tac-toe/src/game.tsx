import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { Confetti } from "@projects/core-ui/confetti";

import { BoardCell } from "./board-cell";
import { CELL_KEYS } from "./cell-keys";
import type { Difficulty, GameStatus, Side } from "./engine";
import type { Score } from "./storage";
import { useTicTacToeGame } from "./use-game";

export type GameProps = {
  difficulty: Difficulty;
  playerSide: Side;
};

export function Game({ difficulty, playerSide }: GameProps): JSX.Element {
  const { board, status, isAiThinking, score, onCellClick, restart } = useTicTacToeGame({
    difficulty,
    playerSide,
  });

  const isGameOver = status.kind === "won" || status.kind === "draw";
  const winningLine = status.kind === "won" ? new Set<number>(status.line) : null;
  const playerWon = status.kind === "won" && status.winner === playerSide;
  const highlightTone: "win" | "loss" | null = !winningLine ? null : playerWon ? "win" : "loss";

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <ScoreLine score={score} />

      {isGameOver ? (
        <EndGameBanner status={status} playerSide={playerSide} />
      ) : (
        <p aria-live="polite" className="text-muted-foreground min-h-6 text-center text-sm">
          {isAiThinking ? "AI's turn" : "Your turn"}
        </p>
      )}

      <div className="grid w-full grid-cols-3 gap-2">
        {board.map((cell, index) => (
          <BoardCell
            key={CELL_KEYS[index]}
            index={index}
            value={cell}
            disabled={cell !== null || isAiThinking || isGameOver}
            highlight={winningLine?.has(index) ? highlightTone : null}
            onClick={onCellClick}
          />
        ))}
      </div>

      {isGameOver ? <Button onClick={restart}>Play again</Button> : null}

      {playerWon ? (
        <div className="pointer-events-none fixed inset-0 z-50">
          <Confetti />
        </div>
      ) : null}
    </div>
  );
}

type EndGameBannerProps = {
  status: Extract<GameStatus, { kind: "won" } | { kind: "draw" }>;
  playerSide: Side;
};

function EndGameBanner({ status, playerSide }: EndGameBannerProps): JSX.Element {
  if (status.kind === "draw") {
    return (
      <output
        aria-live="polite"
        className="border-border flex flex-col items-center gap-1 rounded-md border-2 border-dashed px-6 py-3"
      >
        <span className="text-lg font-semibold">Draw</span>
        <span className="text-muted-foreground text-xs">No three in a row</span>
      </output>
    );
  }

  if (status.winner === playerSide) {
    return (
      <output
        aria-live="polite"
        className="bg-primary text-primary-foreground flex flex-col items-center gap-1 rounded-md px-6 py-3"
      >
        <span className="text-lg font-semibold">You won!</span>
      </output>
    );
  }

  return (
    <output
      aria-live="polite"
      className="border-border text-muted-foreground flex flex-col items-center gap-1 rounded-md border px-6 py-3"
    >
      <span className="text-base font-medium">AI wins</span>
    </output>
  );
}

function ScoreLine({ score }: { score: Score }): JSX.Element {
  return (
    <dl aria-label="Score" className="flex gap-2 text-xs tabular-nums">
      <Stat term="Wins" value={score.wins} className="text-emerald-700 dark:text-emerald-400" />
      <Stat term="Losses" value={score.losses} className="text-destructive" />
      <Stat term="Draws" value={score.draws} className="text-muted-foreground" />
    </dl>
  );
}

function Stat({
  term,
  value,
  className,
}: {
  term: string;
  value: number;
  className: string;
}): JSX.Element {
  return (
    <div className="bg-muted flex items-baseline gap-1.5 rounded-full px-3 py-1">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className={`font-semibold ${className}`}>{value}</dd>
    </div>
  );
}
