/** Account switches must not retain another account's loaded state. */
import { expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useSessionStore } from "@/stores/session";
import { useTransaksiStore } from "@/stores/transaksi";
import { usePajakStore } from "@/stores/pajak";
import { useKuotaStore } from "@/stores/kuota";

it("clears account data when a session ends", async () => {
  setActivePinia(createPinia());
  const session = useSessionStore();
  const transaksi = useTransaksiStore();
  const pajak = usePajakStore();
  const kuota = useKuotaStore();
  transaksi.items = [{ id: "previous" }] as never;
  pajak.dashboard = { previous: true } as never;
  kuota.status = { paid_flag: true } as never;
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
  await session.keluar();
  expect(transaksi.items).toEqual([]);
  expect(pajak.dashboard).toBeNull();
  expect(kuota.status).toBeNull();
  vi.restoreAllMocks();
});

it("ignores a prior account's profile read that finishes after logout", async () => {
  setActivePinia(createPinia());
  const session = useSessionStore();
  const { useProfilStore } = await import("@/stores/profil");
  const profil = useProfilStore();
  let finish!: (response: Response) => void;
  const delayed = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockReturnValueOnce(delayed)
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const reading = profil.muat();
  await session.keluar();
  finish(
    new Response(JSON.stringify({ name: "Previous account", nib_status: "no_nib" }), {
      status: 200,
    }),
  );
  await reading;
  expect(profil.profile).toBeNull();
  fetchMock.mockRestore();
});

it("does not restore a stale session read after logout", async () => {
  setActivePinia(createPinia());
  const session = useSessionStore();
  let finish!: (response: Response) => void;
  const delayed = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockReturnValueOnce(delayed)
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const reading = session.muat();
  await session.keluar();
  finish(
    new Response(JSON.stringify({ user_id: "old", username: "old", email: "old@example.com" }), {
      status: 200,
    }),
  );
  await reading;
  expect(session.user).toBeNull();
  fetchMock.mockRestore();
});
