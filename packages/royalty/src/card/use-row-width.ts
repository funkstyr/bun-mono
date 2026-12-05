import { useCallback, useEffect, useState } from "react";

// The width of the element the returned ref lands on, px, kept current as it resizes. Read as the
// ref attaches (in the commit, so the first paint already lays the row out), then on every
// resize. 0 until then, and where there's no layout (a server render, jsdom).
export function useRowWidth(): [(el: HTMLElement | null) => void, number] {
  const [row, setRow] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);

  const attach = useCallback((el: HTMLElement | null) => {
    setRow(el);

    if (el !== null) {
      setWidth(el.clientWidth);
    }
  }, []);

  useEffect(() => {
    if (row === null || typeof ResizeObserver === "undefined") {
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        setWidth(entry.contentRect.width);
      }
    });

    observer.observe(row);

    return () => observer.disconnect();
  }, [row]);

  return [attach, width];
}
