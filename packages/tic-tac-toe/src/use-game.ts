import { useCallback, useEffect, useRef, useState } from "react";

import { useDelayedAction } from "@projects/core-ui/use-delayed-action";

import { applyMove, emptyBoard, nextAiMove, status } from "./engine";
import type { Board, Difficulty, GameStatus, Side } from "./engine";
import { persistSide, readStats, writeStats } from "./storage";
import type { Score, StatsBlob } from "./storage";

const AI_DELAY_MS = 350;

export type UseTicTacToeGameOptions = {
  difficulty: Difficulty;
  playerSide: Side;
};

export type UseTicTacToeGameResult = {
  board: Board;
  status: GameStatus;
  isAiThinking: boolean;
  score: Score;
  onCellClick: (index: number) => void;
  restart: () => void;
};

export function useTicTacToeGame({
  difficulty,
  playerSide,
}: UseTicTacToeGameOptions): UseTicTacToeGameResult {
  const [board, setBoard] = useState<Board>(() => emptyBoard());
  const [stats, setStats] = useState<StatsBlob>(() => readStats());
  const recordedRef = useRef(false);
  const aiSide: Side = playerSide === "X" ? "O" : "X";
  const gameStatus = status(board);
  const isAiTurn = gameStatus.kind === "playing" && gameStatus.turn === aiSide;

  // A new action per board (including restart), so a pending AI move never
  // lands on a board it was not computed for.
  const aiMove = useCallback(() => {
    setBoard(applyMove(board, nextAiMove(board, aiSide, difficulty), aiSide));
  }, [board, aiSide, difficulty]);

  useDelayedAction(isAiTurn ? AI_DELAY_MS : null, aiMove);

  useEffect(() => {
    if (gameStatus.kind === "playing") {
      recordedRef.current = false;

      return;
    }

    if (recordedRef.current) {
      return;
    }

    recordedRef.current = true;
    setStats((prev) => {
      const current = prev[difficulty];

      const nextForDifficulty: Score =
        gameStatus.kind === "draw"
          ? { ...current, draws: current.draws + 1 }
          : gameStatus.winner === playerSide
            ? { ...current, wins: current.wins + 1 }
            : { ...current, losses: current.losses + 1 };

      const next: StatsBlob = { ...prev, [difficulty]: nextForDifficulty };
      writeStats(next);

      return next;
    });
  }, [gameStatus, difficulty, playerSide]);

  const onCellClick = useCallback(
    (index: number) => {
      if (isAiTurn) {
        return;
      }

      if (gameStatus.kind !== "playing" || gameStatus.turn !== playerSide) {
        return;
      }

      if (board[index] !== null) {
        return;
      }

      setBoard((current) => applyMove(current, index, playerSide));
      persistSide(playerSide);
    },
    [board, gameStatus, isAiTurn, playerSide],
  );

  const restart = useCallback(() => {
    recordedRef.current = false;
    setBoard(emptyBoard());
  }, []);

  return {
    board,
    status: gameStatus,
    isAiThinking: isAiTurn,
    score: stats[difficulty],
    onCellClick,
    restart,
  };
}
