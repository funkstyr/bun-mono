import { useCallback } from "react";
import { Link, useNavigate } from "@tanstack/react-router";

import type { Difficulty } from "@projects/tic-tac-toe/engine";
import { TicTacToeApp } from "@projects/tic-tac-toe/tic-tac-toe-app";

import { OPEN_ROOM_ROUTE } from "./game-routes";
import type { RoomBackend } from "./room-backend";
import type { TicTacToeSearch } from "./tic-tac-toe-search";
import { useDocumentTitle } from "./use-document-title";

type TicTacToePageProps = { search: TicTacToeSearch; backend: RoomBackend | undefined };

// Tic-tac-toe against the bot, with a way to online play when the app has
// somewhere to host Rooms.
export function TicTacToePage({ search, backend }: TicTacToePageProps): React.ReactElement {
  useDocumentTitle("Tic-tac-toe");

  const navigate = useNavigate();

  const handleDifficultyChange = useCallback(
    (next: Difficulty) => {
      void navigate({ to: "/tic-tac-toe", search: { difficulty: next } });
    },
    [navigate],
  );

  return (
    <div className="flex flex-col items-center">
      <TicTacToeApp difficulty={search.difficulty} onDifficultyChange={handleDifficultyChange} />

      {backend !== undefined && (
        <Link
          to={OPEN_ROOM_ROUTE.tictactoe}
          className="text-muted-foreground pb-8 text-sm underline"
        >
          Play a friend online
        </Link>
      )}
    </div>
  );
}
