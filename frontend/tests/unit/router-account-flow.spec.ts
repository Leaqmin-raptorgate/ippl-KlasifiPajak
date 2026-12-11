/** The session guard distinguishes first setup from a failed profile read. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useSessionStore } from "@/stores/session";
import { useProfilStore } from "@/stores/profil";
import { router } from "@/router";

describe("account setup routing", () => {
  beforeEach(() => setActivePinia(createPinia()));
  it("preserves a local destination while routing a new user to setup", async () => {
    const session = useSessionStore();
    session.user = { user_id: "u1", email: "qa@example.com", username: "qa" };
    session.siap = true;
    const profil = useProfilStore();
    vi.spyOn(profil, "muat").mockImplementation(async () => {
      profil.belumAda = true;
    });
    await router.push("/transaksi/baru");
    expect(router.currentRoute.value.path).toBe("/profil");
    expect(router.currentRoute.value.query.lanjut).toBe("/transaksi/baru");
  });
  it("offers retry instead of treating a profile failure as missing", async () => {
    const session = useSessionStore();
    session.user = { user_id: "u1", email: "qa@example.com", username: "qa" };
    session.siap = true;
    const profil = useProfilStore();
    vi.spyOn(profil, "muat").mockImplementation(async () => {
      profil.pesan = "Tidak tersedia";
    });
    await router.push("/dasbor");
    expect(router.currentRoute.value.path).toBe("/pemeriksaan-akun");
  });
  it("preserves the checkout destination when the session has expired", async () => {
    const session = useSessionStore();
    session.siap = true;
    session.sesiBerakhir = true;
    const checkout = "/langganan/kembali?pesanan=ord_1";

    await router.push(checkout);

    expect(router.currentRoute.value.path).toBe("/masuk");
    expect(router.currentRoute.value.query).toEqual({ sesi: "berakhir", lanjut: checkout });
  });
});
