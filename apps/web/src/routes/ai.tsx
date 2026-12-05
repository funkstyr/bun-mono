import { useCallback, useRef, useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { createFileRoute } from "@tanstack/react-router";
import { DefaultChatTransport } from "ai";
import { SendIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { Input } from "@projects/core-ui/input";
import { env } from "@projects/env/web";
import { AiEmptyState } from "@/components/ai/ai-empty-state";
import { AiMessage } from "@/components/ai/ai-message";

export const Route = createFileRoute("/ai")({
  component: RouteComponent,
  head: () => ({ meta: [{ title: "AI Chat" }] }),
});

function RouteComponent() {
  const [input, setInput] = useState("");

  const { messages, sendMessage, regenerate, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: `${env.VITE_SERVER_URL}/ai`,
    }),
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 0) {
      return;
    }

    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // useChat catches request errors itself and surfaces them via `error`.
  const send = useCallback(
    (text: string) => {
      void sendMessage({ text });
    },
    [sendMessage],
  );

  const retry = useCallback(() => {
    void regenerate();
  }, [regenerate]);

  const handleSubmit = useCallback(
    (e: React.SubmitEvent<HTMLFormElement>) => {
      e.preventDefault();
      const text = input.trim();

      if (!text) {
        return;
      }

      send(text);
      setInput("");
    },
    [input, send],
  );

  const busy = status === "submitted" || status === "streaming";
  const lastId = messages.at(-1)?.id;

  return (
    <div className="mx-auto grid h-full min-h-0 w-full max-w-3xl grid-rows-[1fr_auto]">
      <div className="min-h-0 overflow-y-auto px-4 pt-4">
        {messages.length === 0 ? (
          <AiEmptyState onPick={send} />
        ) : (
          <div className="flex flex-col gap-3 pb-4">
            {messages.map((message) => (
              <AiMessage
                key={message.id}
                message={message}
                streaming={
                  status === "streaming" && message.role === "assistant" && message.id === lastId
                }
              />
            ))}

            {status === "submitted" && (
              <p className="text-muted-foreground animate-pulse text-sm">Thinking…</p>
            )}

            {error && (
              <div
                role="alert"
                className="bg-destructive/10 text-destructive flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <span>The assistant couldn&rsquo;t answer: {error.message}</span>

                <Button variant="outline" size="sm" onClick={retry}>
                  Retry
                </Button>
              </div>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t px-4 py-3">
        <Input
          name="prompt"
          aria-label="Message"
          value={input}
          onValueChange={setInput}
          placeholder="Ask anything…"
          className="h-10 flex-1"
          autoComplete="off"
        />

        <Button
          type="submit"
          size="icon-lg"
          aria-label="Send"
          disabled={busy || input.trim().length === 0}
          className="size-10"
        >
          <SendIcon aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
