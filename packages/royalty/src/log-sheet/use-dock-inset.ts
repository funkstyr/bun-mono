import { useEffect } from "react";

// Keeps `--dock-inset` on `element` at the distance from the top of the dock around it
// (`[data-royalty-dock]`) to the bottom of the screen: the room the Log/Chat sheet leaves free.
// The dock is pinned to the bottom, but not at the very end of the page, where it sits in place,
// and it grows and shrinks with the hand, so this follows scrolling and resizing. It writes the
// style directly, so a scroll never re-renders the Table.
export function useDockInset(element: HTMLElement | null): void {
  useEffect(() => {
    const dock = element?.closest<HTMLElement>("[data-royalty-dock]");

    if (!element || !dock) {
      return undefined;
    }

    let frame = 0;

    const measure = () => {
      frame = 0;

      const inset = Math.max(0, window.innerHeight - dock.getBoundingClientRect().top);

      element.style.setProperty("--dock-inset", `${Math.round(inset)}px`);
    };

    const schedule = () => {
      if (frame === 0) {
        frame = requestAnimationFrame(measure);
      }
    };

    measure();

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);

    observer?.observe(dock);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [element]);
}
