// View Transitions as a progressive enhancement: plain DOM, so it works under
// TanStack Redact (ADR-0012). Where the browser has no `startViewTransition`,
// or the user asked for reduced motion, updates just happen.

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

// What a `view-transition-name` stands for. Names are unique per document, so
// each kind is paired with the id of the one thing it names (a card, a Seat).
export type ViewTransitionKind = "card" | "seat";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION).matches;
}

// True where an update may run inside a view transition: the browser has the
// API and the user hasn't asked for reduced motion. A caller that would only
// stage an update for a transition checks it first, and updates directly when false.
export function canViewTransition(): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  return "startViewTransition" in document && !prefersReducedMotion();
}

// Runs `update` inside `document.startViewTransition` (tagged with `types`, for
// `:active-view-transition-type()` rules), or directly where it can't animate.
// Resolves once the update has run, whichever way it ran: to the running
// transition (to wait on its `ready` or `finished`), or null when it ran directly.
export async function withViewTransition(
  update: () => Promise<void> | void,
  types: ReadonlyArray<string> = [],
): Promise<ViewTransition | null> {
  if (!canViewTransition()) {
    await update();

    return null;
  }

  const transition = document.startViewTransition({ update, types: [...types] });

  await transition.updateCallbackDone;

  return transition;
}

// A `view-transition-name` for one card or Seat: `<kind>-<id>`, with every
// character a CSS identifier can't hold (and `_`, the escape) written as
// `_<hex code point>`, so distinct ids never share a name.
export function viewTransitionName(kind: ViewTransitionKind, id: string | number): string {
  const escaped = Array.from(String(id), (char) =>
    /^[A-Za-z0-9-]$/.test(char) ? char : `_${char.codePointAt(0)?.toString(16) ?? ""}`,
  ).join("");

  return `${kind}-${escaped}`;
}

// What TanStack Router tells `types` about a navigation (core-ui doesn't
// depend on the router): no `fromLocation` on the first load.
type RouteChange = { readonly fromLocation?: unknown; readonly pathChanged: boolean };

// The part of the router's `ViewTransitionOptions` a route change uses.
export type RouteViewTransition = {
  readonly types: (change: RouteChange) => Array<string> | false;
};

// TanStack Router's `defaultViewTransition` for both hosts: a page change runs
// as a view transition of type `route` (styles.css animates it). The first
// load, a search- or hash-only change, reduced motion or a browser without the
// API skips it.
export const routeViewTransition: RouteViewTransition = {
  types: ({ fromLocation, pathChanged }) =>
    fromLocation !== undefined && pathChanged && canViewTransition() ? ["route"] : false,
};
