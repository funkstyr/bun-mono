// A view transition's group animation moves a named element from its old box to its new one by
// animating `transform`, `width` and `height`. Motion here animates only `transform` and
// `opacity`, so once the transition's pseudo-elements exist each group keeps its new size and a
// scale from the old size stands in for the resize (`styles.css` sets the groups'
// `transform-origin` to their top-left corner, where the browser's transform places them).

const GROUP = "::view-transition-group(";

type Box = { transform: string; width: number; height: number };

function boxOf(keyframe: ComputedKeyframe | undefined): Box | null {
  const transform = String(keyframe?.["transform"] ?? "");
  const width = Number.parseFloat(String(keyframe?.["width"]));
  const height = Number.parseFloat(String(keyframe?.["height"]));

  if (transform === "" || !(width > 0) || !(height > 0)) {
    return null;
  }

  return { transform, width, height };
}

// The group's move as transform keyframes alone: from the old place, scaled to the old size, to
// the new place at the new size. Null when the keyframes aren't a move between two boxes.
export function transformKeyframes(
  keyframes: ReadonlyArray<ComputedKeyframe>,
): Array<Keyframe> | null {
  const from = boxOf(keyframes[0]);
  const to = boxOf(keyframes.at(-1));

  if (from === null || to === null) {
    return null;
  }

  const scale = `scale(${from.width / to.width}, ${from.height / to.height})`;

  return [{ transform: `${from.transform} ${scale}` }, { transform: to.transform }];
}

// Rewrites every group animation of the running transition to `transform` alone.
export async function moveByTransformOnly(transition: ViewTransition): Promise<void> {
  await transition.ready;

  for (const animation of document.getAnimations()) {
    const effect = animation.effect;

    if (!(effect instanceof KeyframeEffect) || !effect.pseudoElement?.startsWith(GROUP)) {
      continue;
    }

    const keyframes = transformKeyframes(effect.getKeyframes());

    if (keyframes !== null) {
      effect.setKeyframes(keyframes);
    }
  }
}
