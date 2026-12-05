import type { Page } from "@playwright/test";

// One `document.startViewTransition` call as the page saw it: the types it was
// tagged with and, once its pseudo-elements were ready, each one's animation
// with its duration in ms.
export type RecordedTransition = {
  readonly types: ReadonlyArray<string>;
  readonly animations: Array<{ readonly pseudo: string; readonly ms: number }>;
};

declare global {
  interface Window {
    recordedViewTransitions: Array<RecordedTransition>;
  }
}

// Wraps `document.startViewTransition` before the app loads to record every
// call on `window.recordedViewTransitions`; `{ supported: false }` removes the API
// instead, as on a browser without View Transitions.
export async function recordViewTransitions(
  page: Page,
  { supported }: { supported: boolean } = { supported: true },
): Promise<void> {
  await page.addInitScript((keep) => {
    window.recordedViewTransitions = [];

    if (!keep) {
      Reflect.deleteProperty(Document.prototype, "startViewTransition");

      return;
    }

    const start = document.startViewTransition.bind(document);

    document.startViewTransition = (options) => {
      const transition = start(options);
      const types = options !== undefined && "types" in options ? (options.types ?? []) : [];
      const entry: RecordedTransition = { types: [...types], animations: [] };

      window.recordedViewTransitions.push(entry);

      // Once its pseudo-elements exist, note each one's animation.
      void (async () => {
        await transition.ready;

        for (const animation of document.getAnimations()) {
          const effect = animation.effect;

          if (effect instanceof KeyframeEffect && effect.pseudoElement !== null) {
            entry.animations.push({
              pseudo: effect.pseudoElement,
              ms: Number(effect.getComputedTiming().duration),
            });
          }
        }
      })().catch(() => undefined);

      return transition;
    };
  }, supported);
}

export function viewTransitions(page: Page): Promise<Array<RecordedTransition>> {
  return page.evaluate(() => window.recordedViewTransitions);
}
