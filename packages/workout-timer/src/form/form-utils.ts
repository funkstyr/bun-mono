export const firstStringError = (
  errors: ReadonlyArray<string | null | undefined>,
): string | undefined => errors.find((m) => m !== null && m !== undefined) ?? undefined;
