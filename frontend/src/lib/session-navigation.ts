/** Let initial navigation resolve before redirecting an expired session. */
import { START_LOCATION, type RouteLocationNormalizedLoaded } from "vue-router";

export function shouldRedirectOnSessionLoss(route: RouteLocationNormalizedLoaded): boolean {
  return route !== START_LOCATION && route.meta.bare !== true;
}
