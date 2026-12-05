import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { IdlePage } from "./idle-page";
import { guestRoomBackend } from "./room-backend";
import { RoyaltyPage } from "./royalty-page";
import { renderInRouter } from "./testing/render-in-router";
import { TicTacToePage } from "./tic-tac-toe-page";
import { TimerPage } from "./timer-page";

const guests = guestRoomBackend("https://rooms.example");

const EASY = { difficulty: "easy" } as const;

const NO_TIMER = { view: "list", kind: undefined, id: undefined } as const;

// Each page's one heading is its game header's, the bar that stands in for the site header
// on a phone.
const GAME_HEADER_TITLE = "[data-game-header] h1";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("TicTacToePage", () => {
  it("is headed by its game header", async () => {
    await renderInRouter(() => <TicTacToePage search={EASY} backend={undefined} />);

    expect(document.querySelector(GAME_HEADER_TITLE)?.textContent).toBe("Tic-tac-toe");
  });

  it("links to online play when the app has a Room backend", async () => {
    await renderInRouter(() => <TicTacToePage search={EASY} backend={guests} />);

    expect(screen.getByRole("link", { name: "Play a friend online" }).getAttribute("href")).toBe(
      "/tic-tac-toe/m",
    );
  });

  it("hides online play without a Room backend", async () => {
    await renderInRouter(() => <TicTacToePage search={EASY} backend={undefined} />);

    expect(screen.queryByRole("link", { name: "Play a friend online" })).toBeNull();
  });

  it("keeps the chosen difficulty in the URL", async () => {
    const router = await renderInRouter(
      () => <TicTacToePage search={EASY} backend={undefined} />,
      "/tic-tac-toe",
    );

    fireEvent.click(screen.getByRole("radio", { name: "Hard" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ difficulty: "hard" }));
  });
});

describe("RoyaltyPage", () => {
  it("is headed by its game header", async () => {
    await renderInRouter(() => <RoyaltyPage backend={undefined} />);

    expect(document.querySelector(GAME_HEADER_TITLE)?.textContent).toBe("Royalty");
  });

  it("links to online play under the Table when the app has a Room backend", async () => {
    await renderInRouter(() => <RoyaltyPage backend={guests} />);

    expect(
      screen.getByRole("link", { name: "Play with friends online" }).getAttribute("href"),
    ).toBe("/royalty/m");
  });

  // Below 640px of game area the link hides (the phone's Table is one screen), so it's in the
  // Game actions too.
  it("offers online play in the Game actions, which opens a Room", async () => {
    const router = await renderInRouter(() => <RoyaltyPage backend={guests} />, "/royalty");

    fireEvent.click(screen.getByRole("button", { name: "Game actions" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Play with friends online" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/royalty/m"));
  });

  it("hides online play without a Room backend", async () => {
    await renderInRouter(() => <RoyaltyPage backend={undefined} />);

    expect(screen.queryByRole("link", { name: "Play with friends online" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Game actions" }));

    expect(await screen.findByRole("menuitem", { name: "Rules" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Play with friends online" })).toBeNull();
  });
});

describe("IdlePage", () => {
  it("titles the tab for the idle RPG", async () => {
    await renderInRouter(IdlePage);

    expect(document.title).toBe("Idle RPG");
  });

  it("is headed by its game header", async () => {
    await renderInRouter(IdlePage);

    expect(document.querySelector(GAME_HEADER_TITLE)?.textContent).toBe("Idle RPG");
  });
});

describe("TimerPage", () => {
  it("is headed by its game header", async () => {
    await renderInRouter(() => <TimerPage search={NO_TIMER} />, "/timer");

    expect(document.querySelector(GAME_HEADER_TITLE)?.textContent).toBe("Workout Timer");
  });

  it("opens on workouts when no kind is chosen", async () => {
    const router = await renderInRouter(() => <TimerPage search={NO_TIMER} />, "/timer");

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ view: "list", kind: "workout" }),
    );
  });
});
