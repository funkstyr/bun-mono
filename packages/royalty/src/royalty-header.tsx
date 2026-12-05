import { useCallback, useState } from "react";
import type { JSX, ReactNode } from "react";

import { GameAction, GameHeader } from "@projects/core-ui/game-header";

import { RulesModal } from "./rules-modal";

type RoyaltyHeaderProps = {
  title: ReactNode;
  status?: ReactNode;
  // The page's own `GameAction`s, after Rules.
  actions?: ReactNode;
  // Dialogs those actions open: outside the menu, which unmounts its content when it closes.
  children?: ReactNode;
};

// Royalty's header, solo and in a Room: its actions in the Game actions menu, Rules first.
export function RoyaltyHeader({
  title,
  status,
  actions,
  children,
}: RoyaltyHeaderProps): JSX.Element {
  const [rulesOpen, setRulesOpen] = useState(false);

  const openRules = useCallback(() => setRulesOpen(true), []);

  return (
    <>
      <GameHeader
        title={title}
        status={status}
        className="max-w-6xl"
        actions={
          <>
            <GameAction onSelect={openRules}>Rules</GameAction>

            {actions}
          </>
        }
      />

      <RulesModal open={rulesOpen} onOpenChange={setRulesOpen} />

      {children}
    </>
  );
}
