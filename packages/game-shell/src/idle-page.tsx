import { GameHeader } from "@projects/core-ui/game-header";
import { Skeleton } from "@projects/core-ui/skeleton";
import { useIsClient } from "@projects/core-ui/use-is-client";
import { IdleRpgApp } from "@projects/idle-rpg/idle-rpg-app";

import { useDocumentTitle } from "./use-document-title";

// The idle RPG. Its Save lives in localStorage, so the game only renders on
// the client.
export function IdlePage(): React.ReactElement {
  useDocumentTitle("Idle RPG");

  const isClient = useIsClient();

  return (
    <>
      <GameHeader title="Idle RPG" className="max-w-6xl" />

      {isClient ? (
        <IdleRpgApp />
      ) : (
        <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6">
          <Skeleton className="h-12 w-full" />

          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </>
  );
}
