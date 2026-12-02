import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { buttonVariants } from "@bun-mono/core-ui/button-variants";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@bun-mono/core-ui/card";

export const Route = createFileRoute("/")({
  component: RouteComponent,
});

const timerSearch = { view: "list", kind: undefined, id: undefined } as const;
const ticTacToeSearch = { difficulty: "easy" } as const;
const linkButtonClassName = buttonVariants({ variant: "outline", size: "sm" });

function RouteComponent() {
  useEffect(() => {
    document.title = "bun-mono showcase";
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-lg font-medium">bun-mono showcase</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Tic-Tac-Toe</CardTitle>

            <CardDescription>
              Classic tic-tac-toe against a configurable-difficulty bot.
            </CardDescription>
          </CardHeader>

          <CardFooter>
            <Link to="/tic-tac-toe" search={ticTacToeSearch} className={linkButtonClassName}>
              Open Tic-Tac-Toe
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Royalty</CardTitle>

            <CardDescription>
              Four-player shedding card game. You vs. three bots; or watch four bots play in{" "}
              <Link to="/royalty/watch" className="underline underline-offset-2">
                Watch mode
              </Link>
              .
            </CardDescription>
          </CardHeader>

          <CardFooter>
            <Link to="/royalty" className={linkButtonClassName}>
              Open Royalty
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Workout Timer</CardTitle>

            <CardDescription>
              Interval and workout timers that run entirely in your browser.
            </CardDescription>
          </CardHeader>

          <CardFooter>
            <Link to="/timer" search={timerSearch} className={linkButtonClassName}>
              Open Workout Timer
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Idle RPG</CardTitle>

            <CardDescription>
              Idle skilling game: mine, smith, fish and cook. Progress continues while you are away.
            </CardDescription>
          </CardHeader>

          <CardFooter>
            <Link to="/idle" className={linkButtonClassName}>
              Open Idle RPG
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
