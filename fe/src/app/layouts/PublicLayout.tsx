import { useLocation, useRoutes, type RouteObject } from "react-router-dom";
import { useAuthBackground } from "@/features/auth/authBackground";
import { AuthModalsOverPage } from "@/features/auth/modals/AuthModalsOverPage";

interface PublicLayoutProps {
  /** This layout's own child routes, rendered against the shown location. */
  readonly routes: RouteObject[];
}

/**
 * Hosts the public pages, and keeps one mounted under an auth modal it opened.
 *
 * The router matches `/login` to the landing page. When a public page opened
 * the modal, the page it came from is in history state instead, and these
 * routes are rendered against that location: the same route, at the same place
 * in the tree, so React keeps the page — its scroll position, its focus, the
 * control that opened the modal — rather than swapping the landing page in.
 *
 * The routes are rendered through `useRoutes` every time, not only under a
 * modal. An `<Outlet />` normally and `useRoutes` under the modal would be two
 * different trees, and opening the modal would rebuild the page anyway.
 */
export function PublicLayout({ routes }: PublicLayoutProps) {
  const location = useLocation();
  const background = useAuthBackground();
  const page = useRoutes(routes, background ?? location);

  return (
    <>
      {page}
      {background && <AuthModalsOverPage background={background} />}
    </>
  );
}
