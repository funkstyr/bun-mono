import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GameHeader } from "@projects/core-ui/game-header";

import { AppShell } from "./app-shell";
import { NavHeader } from "./nav-header";
import { renderInRouter } from "./testing/render-in-router";

const LINKS = [
  { to: "/timer", label: "Workouts" },
  { to: "/royalty", label: "Royalty" },
] as const;

const HOME = { to: "/", label: "Projects" } as const;

const NAV = { home: HOME, links: LINKS };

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
      <AppShell nav={NAV} exposeAgentOnWindow={false}>
        <p>Page body</p>
      </AppShell>
    ));

    expect(screen.getByRole("navigation", { name: "Primary" })).toBeTruthy();
    expect(screen.getByRole("main").id).toBe("main-content");
    expect(screen.getByRole("main").textContent).toBe("Page body");
    expect(screen.getByRole("link", { name: "Skip to main content" }).getAttribute("href")).toBe(
      "#main-content",
    );
  });

  // Below 640px the site header hides while a game header is on the page (styles.css), so the
  // game header carries the way around the site: every section, home first, and the theme.
  it("hands a game header the site's sections and theme toggle", async () => {
    await renderInRouter(
      () => (
        <AppShell nav={NAV} exposeAgentOnWindow={false}>
          <GameHeader title="Royalty" />
        </AppShell>
      ),
      "/royalty",
    );

    const gameHeader = document.querySelector<HTMLElement>("[data-game-header]");
    const sections = gameHeader?.querySelector<HTMLElement>('[aria-label="Sections"]');

    expect(gameHeader?.querySelector('[aria-label="Dark mode"]')).not.toBeNull();

    if (sections === null || sections === undefined) {
      throw new Error("no Sections menu in the game header");
    }

    fireEvent.click(sections);

    const menu = await screen.findByRole("menu");

    expect(menu.textContent).toBe("ProjectsWorkoutsRoyalty");
    expect(
      within(menu).getByRole("menuitem", { name: "Projects" }).getAttribute("aria-current"),
    ).toBeNull();
    expect(
      within(menu).getByRole("menuitem", { name: "Royalty" }).getAttribute("aria-current"),
    ).toBe("page");
  });

  it("marks its own header, which hides on a phone while a game header is on the page", async () => {
    await renderInRouter(() => (
      <AppShell nav={NAV} exposeAgentOnWindow={false}>
        <p>Page body</p>
      </AppShell>
    ));

    const siteHeader = screen.getByRole("navigation", { name: "Primary" }).closest("header");

    expect(siteHeader?.hasAttribute("data-site-header")).toBe(true);
  });
});
