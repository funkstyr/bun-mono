import { useCallback, useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { type } from "arktype";

import type { Difficulty } from "@projects/tic-tac-toe/engine";
import { TicTacToeApp } from "@projects/tic-tac-toe/tic-tac-toe-app";
import { guestRoomHost } from "@/components/tic-tac-toe/guest-rooms";

const ticTacToeSearchSchema = type({
  "difficulty?": "'easy' | 'medium' | 'hard' | undefined",
});

type TicTacToeSearch = { difficulty: Difficulty };

export const Route = createFileRoute("/tic-tac-toe/")({
  component: RouteComponent,
  validateSearch: (search): TicTacToeSearch => {
    const parsed = ticTacToeSearchSchema(search);

    if (parsed instanceof type.errors) {
      return { difficulty: "easy" };
    }

    return { difficulty: parsed.difficulty ?? "easy" };
  },
});

function RouteComponent() {
  const { difficulty } = Route.useSearch();
  const navigate = useNavigate({ from: "/tic-tac-toe/" });

  useEffect(() => {
    document.title = "Tic-tac-toe — Project Showcase";
  }, []);

  const handleDifficultyChange = useCallback(
    (next: Difficulty) => {
      void navigate({
        to: "/tic-tac-toe",
        search: () => ({ difficulty: next }),
      });
    },
    [navigate],
  );

  return (
    <div className="flex flex-col items-center">
      <TicTacToeApp difficulty={difficulty} onDifficultyChange={handleDifficultyChange} />

      {guestRoomHost !== undefined && (
        <Link to="/tic-tac-toe/m" className="text-muted-foreground pb-8 text-sm underline">
          Play a friend online
        </Link>
      )}
    </div>
  );
}
