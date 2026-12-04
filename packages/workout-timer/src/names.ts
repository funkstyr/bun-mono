// Names for new and copied sets and workouts that don't clash with the saved ones.

type Named = { name: string };

function firstFree(taken: ReadonlySet<string>, first: string, nth: (n: number) => string): string {
  if (!taken.has(first)) {
    return first;
  }

  let n = 2;

  while (taken.has(nth(n))) {
    n++;
  }

  return nth(n);
}

// "Tabata", then "Tabata (2)", "Tabata (3)", …
export function uniqueName(name: string, existing: ReadonlyArray<Named>): string {
  const taken = new Set(existing.map((item) => item.name));

  return firstFree(taken, name, (n) => `${name} (${n})`);
}

// "Tabata (copy)", then "Tabata (copy 2)", "Tabata (copy 3)", …
export function copyName(name: string, existing: ReadonlyArray<Named>): string {
  const taken = new Set(existing.map((item) => item.name));

  return firstFree(taken, `${name} (copy)`, (n) => `${name} (copy ${n})`);
}
