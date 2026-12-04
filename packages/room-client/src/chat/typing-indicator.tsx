import { senderName } from "./sender-name";

type Props = {
  typingUserIds: ReadonlyArray<string>;
  displayNamesByUserId: Readonly<Record<string, string>>;
  myUserId: string | null;
};

const VAGUE_THRESHOLD = 4;

// A typer the Room hasn't named yet. Typers are online Members, so this is
// only ever a brief race; it still must not show a user id.
const UNNAMED_TYPER = "Someone";

export function TypingIndicator({
  typingUserIds,
  displayNamesByUserId,
  myUserId,
}: Props): React.ReactElement | null {
  // The server broadcasts chat.typing to every Member including the sender,
  // so we filter ourselves out here rather than asking the actor to skip
  // self-sends — keeps the broadcast lane uniform.
  const otherIds = typingUserIds.filter((id) => id !== myUserId);

  if (otherIds.length === 0) {
    return null;
  }

  const text = formatTypingText(otherIds, displayNamesByUserId);

  return (
    <div
      aria-live="polite"
      className="text-muted-foreground bg-background px-4 py-1 text-xs italic"
    >
      {text}
    </div>
  );
}

function formatTypingText(
  userIds: ReadonlyArray<string>,
  displayNamesByUserId: Readonly<Record<string, string>>,
): string {
  if (userIds.length >= VAGUE_THRESHOLD) {
    return "Several people are typing…";
  }

  const names = userIds.map((id) => senderName(id, displayNamesByUserId, UNNAMED_TYPER));

  if (names.length === 1) {
    return `${names[0]} is typing…`;
  }

  if (names.length === 2) {
    return `${names[0]} and ${names[1]} are typing…`;
  }

  // Three typers — Oxford-comma form.
  return `${names[0]}, ${names[1]}, and ${names[2]} are typing…`;
}
