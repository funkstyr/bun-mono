import { useEffect } from "react";

// Titles the browser tab while the calling page is mounted. Leaving the page
// puts back whatever title was there before (the app's own, usually).
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;

    document.title = title;

    return () => {
      document.title = previous;
    };
  }, [title]);
}
