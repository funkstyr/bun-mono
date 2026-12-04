import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { useDocumentTitle } from "./use-document-title";

afterEach(cleanup);

it("titles the tab while the page is shown, then puts the old title back", () => {
  document.title = "Project Showcase";

  const { rerender, unmount } = renderHook(({ title }) => useDocumentTitle(title), {
    initialProps: { title: "Royalty" },
  });

  expect(document.title).toBe("Royalty");

  rerender({ title: "Royalty online" });

  expect(document.title).toBe("Royalty online");

  unmount();

  expect(document.title).toBe("Project Showcase");
});
