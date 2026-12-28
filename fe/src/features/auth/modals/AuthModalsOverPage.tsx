import {
  Navigate,
  useLocation,
  useNavigate,
  type Location,
} from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import {
  authPathFor,
  readReturnTo,
  type AuthPath,
} from "@/shared/lib/loginReturn";
import { getAuthModalRoute } from "../authModalRoutes";
import { AuthModals } from "./AuthModals";

interface AuthModalsOverPageProps {
  /** The public page the modal was opened from, still mounted underneath. */
  readonly background: Location;
}

/**
 * The auth modal drawn over the public page that opened it.
 *
 * The page's own entry sits right behind this one in history, so closing is
 * Back: the browser lands on the page at the scroll it had, and Back by hand
 * does the same. Switching between login, register and forgot-password
 * replaces the entry, so one step back always reaches the page.
 */
export function AuthModalsOverPage({ background }: AuthModalsOverPageProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // Same guard as LandingLayout's for the landing page, and the same target
  // the login form goes on to, so the two cannot race to different pages.
  if (isAuthenticated) {
    return <Navigate to={readReturnTo(location.search) ?? "/app"} replace />;
  }

  const close = () => {
    // A sign-in closes the modal right before going on to the app. Going Back
    // then would race that navigation, so the entry becomes the page instead,
    // and Back from the app lands on it.
    if (useAuthStore.getState().isAuthenticated) {
      const { pathname, search, hash, state } = background;
      navigate({ pathname, search, hash }, { replace: true, state });
      return;
    }
    navigate(-1);
  };

  const switchModal = (path: AuthPath) =>
    navigate(authPathFor(path, location.search), {
      replace: true,
      state: location.state,
    });

  return (
    <AuthModals
      activeModal={getAuthModalRoute(location.pathname)}
      onClose={close}
      onSwitch={switchModal}
    />
  );
}
