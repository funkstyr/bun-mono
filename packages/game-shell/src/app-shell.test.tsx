import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AppShell } from "./app-shell";
import { NavHeader } from "./nav-header";
import { renderInRouter } from "./testing/render-in-router";

const LINKS = [
  { to: "/timer", label: "Workouts" },
  { to: "/royalty", label: "Royalty" },
] as const;

const HOME = { to: "/", label: "Projects" } as const;

const HEADER = <NavHeader home={HOME} links={LINKS} />;

const SIGNED_IN = <span>Signed in</span>;

afterEach(cleanup);

describe("NavHeader", () => {
  it("marks the section the page is in", async () => {
    await renderInRouter(() => <NavHeader home={HOME} links={LINKS} />, "/royalty/m");

    expect(screen.getByRole("link", { name: "Royalty" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Workouts" }).getAttribute("aria-current")).toBeNull();
  });

  it("marks home only on the home page itself", async () => {
    await renderInRouter(() => <NavHeader home={HOME} links={LINKS} />, "/timer");

    expect(screen.getByRole("link", { name: "Projects" }).getAttribute("aria-current")).toBeNull();
  });

  it("offers a skip link to the page's main content", async () => {
    await renderInRouter(() => <NavHeader home={HOME} links={LINKS} />);

    expect(screen.getByRole("link", { name: "Skip to main content" }).getAttribute("href")).toBe(
      "#main-content",
    );
  });

  it("lists the sections in a menu too, the current one marked", async () => {
    await renderInRouter(() => <NavHeader home={HOME} links={LINKS} />, "/royalty/m");

    fireEvent.click(screen.getByRole("button", { name: "Sections" }));

    const menu = await screen.findByRole("menu");
    const royalty = within(menu).getByRole("menuitem", { name: "Royalty" });

    expect(royalty.getAttribute("aria-current")).toBe("page");
    expect(royalty.getAttribute("href")).toBe("/royalty");
    expect(
      within(menu).getByRole("menuitem", { name: "Workouts" }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("shows the app's own controls at the end", async () => {
    await renderInRouter(() => <NavHeader home={HOME} links={LINKS} trailing={SIGNED_IN} />);

    expect(screen.getByText("Signed in")).toBeTruthy();
  });
});

describe("AppShell", () => {
  it("puts the page under the header in the skip link's target", async () => {
    await renderInRouter(() => (
      <AppShell header={HEADER} exposeAgentOnWindow={false}>
        <p>Page body</p>
      </AppShell>
    ));

    expect(screen.getByRole("navigation", { name: "Primary" })).toBeTruthy();
    expect(screen.getByRole("main").id).toBe("main-content");
    expect(screen.getByRole("main").textContent).toBe("Page body");
  });
});
