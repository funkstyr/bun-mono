import type { Page } from "@playwright/test";

// One `document.startViewTransition` call as the page saw it: the types it was
// tagged with and each of its pseudo-elements' animations, with its duration in
// ms and the CSS properties its keyframes animate. Read at `ready` and again a
// frame later, so short fades and app-adjusted keyframes both show.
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

        // Read each pseudo-element's animation twice: at `ready`, before a short
        // fade can finish on a loaded machine, and a frame later, once the app has
        // adjusted its own. Keyed by Animation, so the later read wins.
        const recorded = new Map<Animation, RecordedTransition["animations"][number]>();

        const snapshot = () => {
          for (const animation of document.getAnimations()) {
            const effect = animation.effect;

            if (effect instanceof KeyframeEffect && effect.pseudoElement !== null) {
              const properties = new Set(
                effect.getKeyframes().flatMap((frame) => Object.keys(frame)),
              );

              recorded.set(animation, {
                pseudo: effect.pseudoElement,
                ms: Number(effect.getComputedTiming().duration),
                properties: [...properties].filter((key) => !meta.includes(key)).toSorted(),
              });
            }
          }

          entry.animations.splice(0, entry.animations.length, ...recorded.values());
        };

        void (async () => {
          await transition.ready;
          snapshot();
          await new Promise((resolve) => {
            requestAnimationFrame(resolve);
          });
          snapshot();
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
