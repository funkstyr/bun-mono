// jsdom lacks the popover, animation and layout APIs ui-sdk popups call.
// Assigned rather than `??=`: jsdom has some of these without the parts that matter.
HTMLElement.prototype.showPopover = function showPopover() {};

HTMLElement.prototype.hidePopover = function hidePopover() {};

Element.prototype.getAnimations = () => [];

Element.prototype.scrollIntoView = function scrollIntoView() {};

Element.prototype.checkVisibility = () => true;

const noRects = document.createElement("div").getClientRects();

Element.prototype.getClientRects = () => noRects;

document.elementFromPoint = () => null;

document.elementsFromPoint = () => [];

// jsdom has no ResizeObserver, though the DOM lib types say every global has one.
// oxlint-disable-next-line typescript/no-unnecessary-condition -- absent in jsdom despite the DOM types
globalThis.ResizeObserver ??= class {
  observe(): void {}

  unobserve(): void {}

  disconnect(): void {}
};

// next-themes reads the system preference on mount. Tests run with reduced motion, so
// auto-animate stays off (jsdom has no `Element.animate`).
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), {
    matches: query.includes("prefers-reduced-motion: reduce"),
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
  });

document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: "[popover] { display: block !important }",
  }),
);
