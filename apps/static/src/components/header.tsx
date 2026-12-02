import { Link } from "@tanstack/react-router";

import { ThemeToggle } from "@projects/core-ui/theme-toggle";

const ACTIVE_PROPS = { "aria-current": "page" } as const;
const EXACT_ACTIVE_OPTIONS = { exact: true } as const;
const PREFIX_ACTIVE_OPTIONS = { exact: false } as const;

export default function Header() {
  const links = [
    { to: "/tic-tac-toe", label: "Tic-tac-toe" },
    { to: "/royalty", label: "Royalty" },
    { to: "/timer", label: "Workouts" },
    { to: "/idle", label: "Idle" },
  ] as const;

  return (
    <header>
      <a
        href="#main-content"
        className="focus:bg-background focus:text-foreground focus:outline-ring sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:px-3 focus:py-2 focus:shadow focus:outline-2"
      >
        Skip to main content
      </a>
      <div className="flex flex-row items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
        <nav
          aria-label="Primary"
          className="flex min-w-0 [scrollbar-width:none] items-center gap-x-2.5 overflow-x-auto text-sm whitespace-nowrap sm:gap-x-4 sm:text-base md:text-lg"
        >
          <Link
            to="/"
            activeOptions={EXACT_ACTIVE_OPTIONS}
            activeProps={ACTIVE_PROPS}
            className="font-semibold tracking-tight"
          >
            Projects
          </Link>

          <span aria-hidden className="bg-border h-4 w-px shrink-0 sm:h-5" />

          {links.map(({ to, label }) => (
            <Link key={to} to={to} activeOptions={PREFIX_ACTIVE_OPTIONS} activeProps={ACTIVE_PROPS}>
              {label}
            </Link>
          ))}
        </nav>

        <div className="shrink-0">
          <ThemeToggle />
        </div>
      </div>
      <hr />
    </header>
  );
}
