// What the chat calls a User who is no longer in the Room and whose join has
// aged out of the Room's recent events: never a fragment of their user id.
const FORMER_MEMBER = "Former member";

// A User's display name in the chat, from the names the Room has told us
// (its roster, and every join it still remembers), else `fallback`.
export function senderName(
  userId: string,
  names: Readonly<Record<string, string>>,
  fallback: string = FORMER_MEMBER,
): string {
  return names[userId] ?? fallback;
}
