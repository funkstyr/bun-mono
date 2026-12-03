import { Link } from "@tanstack/react-router";

const BOT_SEARCH = { difficulty: "easy" } as const;

// Shown on Room routes when this build has no `VITE_ROOM_HOST` to play on.
export function RoomsUnavailable({
  game = "tic-tac-toe",
}: {
  game?: "tic-tac-toe" | "royalty";
}): React.ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">Online play isn&apos;t available here</h1>

      {game === "royalty" ? (
        <Link to="/royalty" className="text-muted-foreground text-sm underline">
          Play the bots instead
        </Link>
      ) : (
        <Link
          to="/tic-tac-toe"
          search={BOT_SEARCH}
          className="text-muted-foreground text-sm underline"
        >
          Play the bot instead
        </Link>
      )}
    </div>
  );
}
