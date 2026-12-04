export const reservedUsernames = [
  "admin",
  "administrator",
  "root",
  "api",
  "support",
  "help",
  "system",
  "null",
  "undefined",
  "account",
  "settings",
  "login",
  "signup",
  "signin",
  "signout",
  "me",
  "user",
  "users",
] as const;

const reservedSet: ReadonlySet<string> = new Set(reservedUsernames.map((w) => w.toLowerCase()));

// Case-insensitive: "Admin" is as reserved as "admin".
export function isReservedUsername(value: string): boolean {
  return reservedSet.has(value.toLowerCase());
}
