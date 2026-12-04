import { useCallback } from "react";
import { SparklesIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";

type Props = {
  onPick: (prompt: string) => void;
};

const SUGGESTIONS = [
  "Explain how Royalty's tribute phase works",
  "Plan a 20-minute interval workout",
  "Give me a tic-tac-toe opening strategy",
] as const;

// Before the first message: what this page is, plus prompts to start from.
export function AiEmptyState({ onPick }: Props): React.ReactElement {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-2 py-10 text-center">
      <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>

      <div>
        <h1 className="text-xl font-semibold tracking-tight">Ask me anything</h1>

        <p className="text-muted-foreground mt-1 text-sm">
          Answers stream in as they&rsquo;re written. Try one of these:
        </p>
      </div>

      <ul className="flex w-full max-w-md flex-col gap-2">
        {SUGGESTIONS.map((prompt) => (
          <li key={prompt}>
            <Suggestion prompt={prompt} onPick={onPick} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Suggestion({ prompt, onPick }: { prompt: string } & Props): React.ReactElement {
  const pick = useCallback(() => onPick(prompt), [onPick, prompt]);

  return (
    <Button
      variant="outline"
      onClick={pick}
      className="h-auto w-full justify-start py-2 text-left text-sm whitespace-normal"
    >
      {prompt}
    </Button>
  );
}
