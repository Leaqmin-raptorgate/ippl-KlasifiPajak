/** Verification links and resend use the public account contract. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
const call = vi.fn();
vi.mock("@/lib/api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")),
  api: (...args: unknown[]) => call(...args),
}));
import { useSessionStore } from "@/stores/session";

describe("email verification", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    call.mockReset();
    call.mockResolvedValue({ message: "ok" });
  });
  it("sends a token to confirm and an email to resend", async () => {
    const session = useSessionStore();
    await session.verifikasiSurel("synthetic-token");
    expect(call).toHaveBeenCalledWith(
      "/auth/email-verification/confirm",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: "synthetic-token" }),
      }),
    );
    await session.kirimUlangVerifikasi("qa@example.com");
    expect(call).toHaveBeenCalledWith(
      "/auth/email-verification/resend",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "qa@example.com" }),
      }),
    );
  });
});
