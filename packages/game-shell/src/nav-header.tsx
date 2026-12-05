import { Link } from "@tanstack/react-router";

import { ThemeToggle } from "@projects/core-ui/theme-toggle";

import { NavMenu } from "./nav-menu";

const ACTIVE_PROPS = { "aria-current": "page" } as const;
const EXACT_ACTIVE_OPTIONS = { exact: true } as const;
const PREFIX_ACTIVE_OPTIONS = { exact: false } as const;

// Sections are muted until current; the current one is underlined in the brand color.
const SECTION_LINK_CLASS =
  "text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:decoration-primary rounded-sm py-1 underline-offset-[0.4em] transition-colors decoration-2 aria-[current=page]:underline focus-visible:outline-ring focus-visible:outline-2";

export type NavLink = { to: string; label: string };

export type NavHeaderProps = {
  // The app's home, set apart from the sections and active only on itself.
  home: NavLink;
  // Sections: each is active on its own path and everything under it.
  links: ReadonlyArray<NavLink>;
  // The app's own controls after the theme toggle (a user menu, say).
  trailing?: React.ReactNode;
};

// The app's top bar: primary nav (a menu on narrow screens), theme toggle. Below 640px it
// hides while a game header is on the page (styles.css), which then carries both.
export function NavHeader({ home, links, trailing }: NavHeaderProps): React.ReactElement {
  return (
    <header
      data-site-header
      className="bg-background/85 supports-backdrop-filter:bg-background/70 sticky top-0 z-40 border-b backdrop-blur"
    >
      <div className="flex flex-row items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-1">
          <div className="sm:hidden">
            <NavMenu links={links} />
          </div>

          <nav
            aria-label="Primary"
            className="flex min-w-0 [scrollbar-width:none] items-center gap-x-2.5 overflow-x-auto text-sm whitespace-nowrap sm:gap-x-4 sm:text-base md:text-lg"
          >
            <Link
              to={home.to}
              activeOptions={EXACT_ACTIVE_OPTIONS}
              activeProps={ACTIVE_PROPS}
              className="hover:text-primary aria-[current=page]:text-primary focus-visible:outline-ring rounded-sm font-semibold tracking-tight transition-colors focus-visible:outline-2"
            >
              {home.label}
            </Link>

            <span aria-hidden className="bg-border hidden h-5 w-px shrink-0 sm:block" />

            {links.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                activeOptions={PREFIX_ACTIVE_OPTIONS}
                activeProps={ACTIVE_PROPS}
                className={`hidden sm:inline ${SECTION_LINK_CLASS}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />

          {trailing}
        </div>
      </div>
    </header>
  );
}
