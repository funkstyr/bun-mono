import { useMemo } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { CheckIcon, MenuIcon } from "lucide-react";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@projects/core-ui/menu";

import type { NavLink } from "./nav-header";

type NavMenuProps = {
  // Listed first and current only on itself, when the bar has no home link of its own.
  home?: NavLink;
  links: ReadonlyArray<NavLink>;
};

const selectPathname = (state: { location: { pathname: string } }): string =>
  state.location.pathname;

function isCurrent(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

// Home is current only on itself: every path is under it.
function isHome(pathname: string, to: string): boolean {
  return pathname === to || `${pathname}/` === to;
}

// The sections on narrow screens, where they don't fit in a row: a menu
// button that opens a sheet of links, the current one checked.
export function NavMenu({ home, links }: NavMenuProps): React.ReactElement {
  const pathname = useRouterState({ select: selectPathname });

  return (
    <Menu presentation="auto">
      <MenuTrigger variant="ghost" size="icon" aria-label="Sections">
        <MenuIcon aria-hidden="true" />
      </MenuTrigger>

      <MenuContent align="start" className="min-w-48">
        {home ? (
          <NavMenuItem to={home.to} label={home.label} current={isHome(pathname, home.to)} />
        ) : null}

        {links.map(({ to, label }) => (
          <NavMenuItem key={to} to={to} label={label} current={isCurrent(pathname, to)} />
        ))}
      </MenuContent>
    </Menu>
  );
}

function NavMenuItem({ to, label, current }: NavLink & { current: boolean }): React.ReactElement {
  const link = useMemo(
    () => <Link to={to} aria-current={current ? "page" : undefined} />,
    [to, current],
  );

  return (
    <MenuItem render={link} className="justify-between text-sm aria-[current=page]:font-semibold">
      {label}

      {current && <CheckIcon aria-hidden="true" className="text-primary" />}
    </MenuItem>
  );
}
