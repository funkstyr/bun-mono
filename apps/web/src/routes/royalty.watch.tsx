import { createFileRoute, lazyRouteComponent, notFound } from "@tanstack/react-router";

// Watch mode and its sim panel are a dev tool. A production build replaces
// `import.meta.env.DEV` with `false`, so the import below is dead code and
// the sim never reaches the bundle; the route only answers Not Found.
export const Route = createFileRoute("/royalty/watch")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      notFound({ throw: true });
    }
  },
  component: import.meta.env.DEV
    ? lazyRouteComponent(() => import("@projects/royalty/royalty-watch"), "RoyaltyWatch")
    : NotInThisBuild,
});

function NotInThisBuild(): null {
  return null;
}
