import { useCallback, useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { GameAction, GameHeader, GameToggle, SiteNavProvider } from "./game-header";

type MediaList = EventTarget & { matches: boolean; media: string };

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

// A screen `width` px wide, answering max-width queries the way a browser would.
function viewport(width: number) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn<(media: string) => MediaList>((media) => {
      const max = /max-width:\s*([\d.]+)px/.exec(media)?.[1];

      return Object.assign(new EventTarget(), {
        matches: max !== undefined && width <= Number(max),
        media,
      });
    }),
  );
}

const SITE_NAV = {
  leading: <button type="button">Sections</button>,
  trailing: <button type="button">Dark mode</button>,
};

test("names the page with the game's title and shows its status beside it", () => {
  render(<GameHeader title="Royalty" status="Game 3" />);

  const header = screen.getByRole("heading", { level: 1, name: "Royalty" }).closest("header");

  expect(header?.textContent).toBe("RoyaltyGame 3");
});

test("the game's actions sit in a Game actions menu", () => {
  viewport(1024);

  const onRestart = vi.fn<() => void>();

  render(
    <GameHeader
      title="Royalty"
      actions={
        <>
          <GameAction>Rules</GameAction>

          <GameAction onSelect={onRestart}>Restart</GameAction>
        </>
      }
    />,
  );

  expect(screen.queryByRole("menuitem", { name: "Restart" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  const menu = screen.getByRole("menu");

  expect(within(menu).getByRole("menuitem", { name: "Rules" })).toBeTruthy();

  fireEvent.click(within(menu).getByRole("menuitem", { name: "Restart" }));

  expect(onRestart).toHaveBeenCalledOnce();
  expect(screen.queryByRole("menu")).toBeNull();
});

test("a game without actions has no Game actions menu", () => {
  render(<GameHeader title="Idle RPG" />);

  expect(screen.queryByRole("button", { name: "Game actions" })).toBeNull();
});

test("it carries the site's navigation, so on a phone it can stand in for the site header", () => {
  render(
    <SiteNavProvider value={SITE_NAV}>
      <GameHeader title="Royalty" />
    </SiteNavProvider>,
  );

  for (const name of ["Royalty", "Sections", "Dark mode"]) {
    expect(screen.getByRole("heading", { name: "Royalty" }).closest("[data-game-header]")).toBe(
      screen.getByText(name).closest("[data-game-header]"),
    );
  }

  expect(screen.getByText("Sections").closest("[data-game-header]")).not.toBeNull();
});

test("on a phone the Game actions are a sheet, and an action runs once it has closed", async () => {
  viewport(375);

  const onRestart = vi.fn<() => void>();

  render(
    <GameHeader
      title="Royalty"
      actions={
        <>
          <GameAction>Rules</GameAction>

          <GameAction onSelect={onRestart}>Restart</GameAction>
        </>
      }
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  const sheet = screen.getByRole("dialog", { name: "Game actions" });

  expect(within(sheet).getByRole("button", { name: "Rules" })).toBeTruthy();

  await act(async () => {
    fireEvent.click(within(sheet).getByRole("button", { name: "Restart" }));
  });

  await vi.waitFor(() => expect(onRestart).toHaveBeenCalledOnce());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Game actions" }));
});

function ToggleHeader({ onChange }: { onChange: (on: boolean) => void }) {
  const [on, setOn] = useState(false);

  const change = useCallback(
    (next: boolean) => {
      setOn(next);
      onChange(next);
    },
    [onChange],
  );

  return (
    <GameHeader
      title="Royalty"
      actions={
        <>
          <GameAction>Rules</GameAction>

          <GameToggle checked={on} onCheckedChange={change}>
            Vibrate
          </GameToggle>
        </>
      }
    />
  );
}

test("a setting in the Game actions menu is a checkbox item that leaves the menu open", () => {
  viewport(1024);

  const onChange = vi.fn<(on: boolean) => void>();

  render(<ToggleHeader onChange={onChange} />);

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  const item = within(screen.getByRole("menu")).getByRole("menuitemcheckbox", { name: "Vibrate" });

  expect(item.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(item);

  expect(onChange).toHaveBeenCalledWith(true);
  expect(screen.getByRole("menu")).toBeTruthy();
  expect(item.getAttribute("aria-checked")).toBe("true");
});

test("on a phone a setting in the Game actions is a switch named by its label", () => {
  viewport(375);

  const onChange = vi.fn<(on: boolean) => void>();

  render(<ToggleHeader onChange={onChange} />);

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

  const sheet = screen.getByRole("dialog", { name: "Game actions" });

  const toggle = within(sheet).getByRole("switch", { name: "Vibrate" });

  fireEvent.click(toggle);

  expect(onChange).toHaveBeenCalledWith(true);
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("dialog", { name: "Game actions" })).toBeTruthy();
});
