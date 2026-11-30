/** Initial session checks must not replace public landing navigation. */
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter, START_LOCATION } from "vue-router";
import { shouldRedirectOnSessionLoss } from "@/lib/session-navigation";

describe("session loss navigation", () => {
  it("leaves initial navigation to the router guard", () => {
    expect(shouldRedirectOnSessionLoss(START_LOCATION)).toBe(false);
    const router = createRouter({ history: createMemoryHistory(), routes: [] });
    expect(shouldRedirectOnSessionLoss(router.currentRoute.value)).toBe(false);
  });
  it("redirects active protected pages but leaves public pages alone", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: {}, meta: { bare: true } },
        { path: "/dasbor", component: {} },
      ],
    });
    await router.push("/");
    expect(shouldRedirectOnSessionLoss(router.currentRoute.value)).toBe(false);
    await router.push("/dasbor");
    expect(shouldRedirectOnSessionLoss(router.currentRoute.value)).toBe(true);
  });
});
