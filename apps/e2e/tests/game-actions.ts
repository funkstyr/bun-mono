import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

// A game page's actions (Rules, Restart, End session, Close Room, Leave seat) live behind its
// header's Game actions button (⋯): a bottom sheet of buttons below 640px, a menu wider.
export function gameActionsButton(page: Page): Locator {
  return page.getByRole("button", { name: "Game actions" });
}

// The open sheet or menu.
function gameActions(page: Page): Locator {
  return page.getByRole("dialog", { name: "Game actions" }).or(page.getByRole("menu"));
}

// One action in it, by name: a button in the sheet, a menu item in the menu.
export function gameAction(actions: Locator, name: string): Locator {
  return actions
    .getByRole("button", { name, exact: true })
    .or(actions.getByRole("menuitem", { name, exact: true }));
}

// Every action, in order (check their names with toHaveText).
export function allGameActions(actions: Locator): Locator {
  return actions.locator("[data-game-action]");
}

export async function openGameActions(page: Page): Promise<Locator> {
  await gameActionsButton(page).click();

  const actions = gameActions(page);

  await expect(actions).toBeVisible();

  return actions;
}

// Opens the actions and chooses `name`.
export async function chooseGameAction(page: Page, name: string): Promise<void> {
  const actions = await openGameActions(page);

  await gameAction(actions, name).click();
  await expect(actions).toBeHidden();
}

// Whether the actions offer `name` (retried, so a Room's Table can arrive): opens them, looks,
// closes them.
export async function expectGameAction(page: Page, name: string, offered = true): Promise<void> {
  const actions = await openGameActions(page);

  await expect(gameAction(actions, name)).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
  await expect(actions).toBeHidden();
}
