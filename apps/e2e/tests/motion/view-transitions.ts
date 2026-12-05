import type { Page } from "@playwright/test";

// One `document.startViewTransition` call as the page saw it: the types it was
// tagged with and, once its pseudo-elements were ready (and the app had a frame
// to adjust them), each one's animation with its duration in ms and the CSS
// properties its keyframes animate.
export type RecordedTransition = {
  readonly types: ReadonlyArray<string>;
  readonly animations: Array<{
    readonly pseudo: string;
    readonly ms: number;
    readonly properties: ReadonlyArray<string>;
  }>;
};

// Keyframe members that aren't animated properties.
const KEYFRAME_META = ["composite", "computedOffset", "easing", "offset"];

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
  await page.addInitScript(
    ({ keep, meta }) => {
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
          await new Promise((resolve) => {
            requestAnimationFrame(resolve);
          });

          for (const animation of document.getAnimations()) {
            const effect = animation.effect;

            if (effect instanceof KeyframeEffect && effect.pseudoElement !== null) {
              const properties = new Set(
                effect.getKeyframes().flatMap((frame) => Object.keys(frame)),
              );

              entry.animations.push({
                pseudo: effect.pseudoElement,
                ms: Number(effect.getComputedTiming().duration),
                properties: [...properties].filter((key) => !meta.includes(key)).toSorted(),
              });
            }
          }
        })().catch(() => undefined);

        return transition;
      };
    },
    { keep: supported, meta: KEYFRAME_META },
  );
}

export function viewTransitions(page: Page): Promise<Array<RecordedTransition>> {
  return page.evaluate(() => window.recordedViewTransitions);
}
