import { Link } from "@tanstack/react-router";

import { buttonVariants } from "@projects/core-ui/button-variants";
import { CardFooter } from "@projects/core-ui/card";
import { cn } from "@projects/core-ui/utils";

import { IdleRpgArt, RoyaltyArt, TicTacToeArt, WorkoutTimerArt } from "./launcher/project-art";
import { ProjectCard, ProjectHero, ProjectInfo } from "./launcher/project-card";

type ProjectsGridProps = {
  // Link Royalty's Watch mode, which only dev builds mount.
  showWatchMode?: boolean;
};

const TIMER_SEARCH = { view: "list" } as const;
const TIC_TAC_TOE_SEARCH = { difficulty: "easy" } as const;

// 44px on touch screens, the target size core-ui's controls meet there.
const OPEN_LINK_CLASS = cn(buttonVariants({ size: "sm" }), "pointer-coarse:min-h-11");

const TIC_TAC_TOE_TAGS = ["Game", "Vs. bot", "Quick play"] as const;
const ROYALTY_TAGS = ["Card game", "4 players", "Spectate"] as const;
const TIMER_TAGS = ["Fitness", "Intervals", "Offline"] as const;
const IDLE_TAGS = ["Idle", "Skilling", "Saves locally"] as const;

// The launcher both apps' home pages show: one card per game or tool.
export function ProjectsGrid({ showWatchMode = false }: ProjectsGridProps): React.ReactElement {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
      <ProjectCard>
        <ProjectHero className="bg-linear-to-br from-sky-500/15 to-indigo-500/25">
          <TicTacToeArt />
        </ProjectHero>

        <ProjectInfo title="Tic-Tac-Toe" tags={TIC_TAC_TOE_TAGS}>
          Classic tic-tac-toe against a configurable-difficulty bot.
        </ProjectInfo>

        <CardFooter className="mt-auto">
          <Link to="/tic-tac-toe" search={TIC_TAC_TOE_SEARCH} className={OPEN_LINK_CLASS}>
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
          {showWatchMode && (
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
          <Link to="/royalty" className={OPEN_LINK_CLASS}>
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
          <Link to="/timer" search={TIMER_SEARCH} className={OPEN_LINK_CLASS}>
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
          <Link to="/idle" className={OPEN_LINK_CLASS}>
            Open Idle RPG
          </Link>
        </CardFooter>
      </ProjectCard>
    </div>
  );
}
