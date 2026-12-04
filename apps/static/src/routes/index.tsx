import { createFileRoute, Link } from "@tanstack/react-router";

import { buttonVariants } from "@projects/core-ui/button-variants";
import { CardFooter } from "@projects/core-ui/card";
import { useDocumentTitle } from "@projects/game-shell/use-document-title";

import { IdleRpgArt, RoyaltyArt, TicTacToeArt, WorkoutTimerArt } from "../components/project-art";
import { ProjectCard, ProjectHero, ProjectInfo } from "../components/project-card";

export const Route = createFileRoute("/")({
  component: RouteComponent,
});

const timerSearch = { view: "list", kind: undefined, id: undefined } as const;
const ticTacToeSearch = { difficulty: "easy" } as const;
const linkButtonClassName = buttonVariants({ variant: "outline", size: "sm" });

const TIC_TAC_TOE_TAGS = ["Game", "Vs. bot", "Quick play"] as const;
const ROYALTY_TAGS = ["Card game", "4 players", "Spectate"] as const;
const TIMER_TAGS = ["Fitness", "Intervals", "Offline"] as const;
const IDLE_TAGS = ["Idle", "Skilling", "Saves locally"] as const;

function RouteComponent() {
  useDocumentTitle("Projects");

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-16 sm:pt-8">
      <header className="mb-6 sm:mb-8">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Projects</h1>

        <p className="text-muted-foreground mt-1 text-sm">
          Small games and tools that run entirely in your browser.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
        <ProjectCard>
          <ProjectHero className="bg-linear-to-br from-sky-500/15 to-indigo-500/25">
            <TicTacToeArt />
          </ProjectHero>

          <ProjectInfo title="Tic-Tac-Toe" tags={TIC_TAC_TOE_TAGS}>
            Classic tic-tac-toe against a configurable-difficulty bot.
          </ProjectInfo>

          <CardFooter className="mt-auto">
            <Link to="/tic-tac-toe" search={ticTacToeSearch} className={linkButtonClassName}>
              Open Tic-Tac-Toe
            </Link>
          </CardFooter>
        </ProjectCard>

        <ProjectCard>
          <ProjectHero className="bg-linear-to-br from-amber-400/20 to-rose-500/25">
            <RoyaltyArt />
          </ProjectHero>

          <ProjectInfo title="Royalty" tags={ROYALTY_TAGS}>
            Four-player shedding card game. You vs. three bots.
            {import.meta.env.DEV && (
              <>
                {" "}
                Dev build:{" "}
                <Link to="/royalty/watch" className="underline underline-offset-2">
                  Watch mode
                </Link>
                .
              </>
            )}
          </ProjectInfo>

          <CardFooter className="mt-auto">
            <Link to="/royalty" className={linkButtonClassName}>
              Open Royalty
            </Link>
          </CardFooter>
        </ProjectCard>

        <ProjectCard>
          <ProjectHero className="bg-linear-to-br from-emerald-500/15 to-teal-500/25">
            <WorkoutTimerArt />
          </ProjectHero>

          <ProjectInfo title="Workout Timer" tags={TIMER_TAGS}>
            Interval and workout timers that run entirely in your browser.
          </ProjectInfo>

          <CardFooter className="mt-auto">
            <Link to="/timer" search={timerSearch} className={linkButtonClassName}>
              Open Workout Timer
            </Link>
          </CardFooter>
        </ProjectCard>

        <ProjectCard>
          <ProjectHero className="bg-linear-to-br from-violet-500/15 to-stone-500/25">
            <IdleRpgArt />
          </ProjectHero>

          <ProjectInfo title="Idle RPG" tags={IDLE_TAGS}>
            Idle skilling game: mine, smith, fish and cook. Progress continues while you are away.
          </ProjectInfo>

          <CardFooter className="mt-auto">
            <Link to="/idle" className={linkButtonClassName}>
              Open Idle RPG
            </Link>
          </CardFooter>
        </ProjectCard>
      </div>
    </div>
  );
}
