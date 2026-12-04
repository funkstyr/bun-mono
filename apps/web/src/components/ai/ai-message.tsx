import type { UIMessage } from "ai";
import { Streamdown } from "streamdown";

type Props = {
  message: UIMessage;
  // This message is the assistant's reply still streaming in.
  streaming: boolean;
};

// One turn: the user's on the right in the brand color, the assistant's on the left.
export function AiMessage({ message, streaming }: Props): React.ReactElement {
  const fromUser = message.role === "user";

  return (
    <article
      aria-label={fromUser ? "You" : "Assistant"}
      className={
        fromUser
          ? "bg-primary text-primary-foreground ml-auto max-w-[85%] rounded-2xl rounded-br-sm px-4 py-2 text-sm"
          : "bg-card ring-foreground/10 mr-auto max-w-[85%] rounded-2xl rounded-bl-sm px-4 py-3 text-sm ring-1"
      }
    >
      {message.parts.map((part, index) =>
        part.type === "text" ? (
          <Streamdown
            // oxlint-disable-next-line react/no-array-index-key -- parts have no id and are append-only while streaming, so position is stable
            key={`${message.id}-${index}`}
            isAnimating={streaming}
          >
            {part.text}
          </Streamdown>
        ) : null,
      )}
    </article>
  );
}
