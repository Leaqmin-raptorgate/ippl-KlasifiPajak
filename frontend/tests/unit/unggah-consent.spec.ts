/** Receipt entry gates the picker and keeps OCR suggestions editable. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { ApiFailure } from "@/lib/api";
import KuotaPage from "@/pages/KuotaPage.vue";
import TransaksiBaruPage from "@/pages/TransaksiBaruPage.vue";
import { useKuotaStore } from "@/stores/kuota";
import { useProfilStore } from "@/stores/profil";
import { useSessionStore } from "@/stores/session";
import { useTransaksiStore } from "@/stores/transaksi";

const PAID = {
  subscription_tier: "berbayar",
  paid_flag: true,
  valid_until_utc: null,
  valid_until_local: null,
  available_plans: [],
};

beforeEach(() => sessionStorage.clear());

async function setup(paid = true, consent = true, missingProfile = false) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const profile = useProfilStore();
  profile.belumAda = missingProfile;
  vi.spyOn(profile, "muat").mockResolvedValue(undefined);
  const quota = useKuotaStore();
  if (paid) quota.status = PAID;
  vi.spyOn(quota, "muat").mockResolvedValue(undefined);
  const session = useSessionStore();
  session.user = {
    user_id: "u",
    email: "a@b.test",
    username: "a",
    ai_consent_at: consent ? "2026-11-01T00:00:00Z" : null,
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: TransaksiBaruPage },
      { path: "/kuota", name: "kuota", component: KuotaPage },
      { path: "/profil", component: { template: "<div />" } },
      { path: "/transaksi/:id", component: { template: "<div />" } },
    ],
  });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(TransaksiBaruPage, {
    global: { plugins: [pinia, router], stubs: { AppIcon: true } },
  });
  await flushPromises();
  async function clickButton(label: string) {
    const button = wrapper.findAll("button").find((item) => item.text().includes(label));
    expect(button, `button ${label}`).toBeDefined();
    await button!.trigger("click");
  }
  async function pick(file: File) {
    const realCreate = document.createElement.bind(document);
    const input = realCreate("input");
    const spy = vi
      .spyOn(document, "createElement")
      .mockImplementation(((tag: string) =>
        tag === "input" ? input : realCreate(tag)) as typeof document.createElement);
    await clickButton("Pilih foto");
    spy.mockRestore();
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    input.onchange?.(new Event("change"));
    await flushPromises();
  }
  return { wrapper, session, router, quota, clickButton, pick };
}

describe("receipt upload and AI consent", () => {
  it("shows manual and photo choices first, with a short prompt linking to shared privacy settings", async () => {
    const { wrapper, clickButton } = await setup(true, false);
    const upload = vi.spyOn(useTransaksiStore(), "unggahStruk");
    expect(wrapper.text()).toContain("Isi manual");
    expect(wrapper.text()).toContain("Baca dari foto");
    expect(wrapper.text().indexOf("Baca dari foto")).toBeLessThan(
      wrapper.text().indexOf("Detail transaksi"),
    );
    await clickButton("Baca dari foto");
    expect(wrapper.text()).toContain("JPEG atau PNG, maksimal 8 MB");
    expect(wrapper.text()).toContain("AI bersifat opsional");
    expect(wrapper.get('a[href="/profil#privasi-ai"]').exists()).toBe(true);
    const create = vi.spyOn(document, "createElement");
    await clickButton("Pilih foto");
    expect(create).not.toHaveBeenCalledWith("input");
    create.mockRestore();
    expect(wrapper.get('[role="alert"]').text()).toContain("Aktifkan persetujuan AI di Profil");
    expect(upload).not.toHaveBeenCalled();
  });

  it("uploads only after shared consent is enabled, then lets the user review and edit OCR results", async () => {
    const { wrapper, session, clickButton, pick } = await setup(true, false);
    let resolveUpload!: (value: {
      image_id: string;
      candidate_fields: { client_name: string; amount_idr: number };
    }) => void;
    const upload = vi.spyOn(useTransaksiStore(), "unggahStruk").mockReturnValue(
      new Promise((resolve) => {
        resolveUpload = resolve;
      }),
    );
    await clickButton("Baca dari foto");
    await clickButton("Pilih foto");
    expect(upload).not.toHaveBeenCalled();
    session.user = { ...session.user!, ai_consent_at: "2026-11-01T00:00:00Z" };
    await flushPromises();
    const file = new File(["jpeg"], "struk.jpg", { type: "image/jpeg" });
    await pick(file);
    expect(upload).toHaveBeenCalledOnce();
    expect(upload.mock.calls[0]?.[0]).toEqual(file);
    expect(wrapper.text()).toContain("Membaca struk");
    resolveUpload({
      image_id: "img-1",
      candidate_fields: { client_name: "Toko", amount_idr: 100000 },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("Periksa hasil sebelum menyimpan");
    expect((wrapper.get("#klien").element as HTMLInputElement).value).toBe("Toko");
    await wrapper.get("#klien").setValue("Toko diperbaiki");
    expect((wrapper.get("#klien").element as HTMLInputElement).value).toBe("Toko diperbaiki");
  });

  it("blocks a free account before opening the picker and links to the paid-plan notice", async () => {
    const { wrapper, router, clickButton } = await setup(false, true);
    const upload = vi.spyOn(useTransaksiStore(), "unggahStruk");
    await clickButton("Baca dari foto");
    expect(wrapper.text()).toContain("memerlukan paket berbayar");
    expect(wrapper.findAll("button").some((button) => button.text().includes("Pilih foto"))).toBe(
      false,
    );
    expect(upload).not.toHaveBeenCalled();
    const link = wrapper.get('a[href="/kuota?alasan=ocr_berbayar"]');
    await router.push(link.attributes("href")!);
    const kuota = mount(KuotaPage, { global: { plugins: [router], stubs: { AppIcon: true } } });
    await flushPromises();
    expect(kuota.get(".alasan-notice").text()).toContain(
      "Unggah struk hanya untuk akun berbayar aktif",
    );
  });

  it("refreshes quotas and offers the upgrade link when the server rejects an expired plan", async () => {
    const { wrapper, quota, clickButton, pick } = await setup();
    const upload = vi
      .spyOn(useTransaksiStore(), "unggahStruk")
      .mockRejectedValue(
        new ApiFailure(403, "PAID_SUBSCRIPTION_REQUIRED", "Langganan berbayar sudah berakhir."),
      );
    const reload = vi.mocked(quota.muat);
    reload.mockClear();
    await clickButton("Baca dari foto");
    await pick(new File(["a"], "a.jpg", { type: "image/jpeg" }));
    expect(upload).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledWith(true);
    expect(wrapper.text()).toContain("Unggah struk hanya untuk akun berbayar aktif");
    expect(wrapper.get('a[href="/kuota?alasan=ocr_berbayar"]').exists()).toBe(true);
  });

  it("keeps manual entry available without AI and preserves its draft when switching modes", async () => {
    const { wrapper, clickButton } = await setup(true, false);
    await wrapper.get("#klien").setValue("Draf klien");
    await clickButton("Baca dari foto");
    await clickButton("Isi manual");
    expect((wrapper.get("#klien").element as HTMLInputElement).value).toBe("Draf klien");
    expect(useSessionStore().persetujuanAi).toBe(false);
  });

  it("stops new OCR requests after consent is withdrawn", async () => {
    const { wrapper, session, clickButton, pick } = await setup();
    const upload = vi
      .spyOn(useTransaksiStore(), "unggahStruk")
      .mockResolvedValue({ image_id: "img-A", candidate_fields: {} });
    await clickButton("Baca dari foto");
    await pick(new File(["a"], "a.jpg", { type: "image/jpeg" }));
    const review = wrapper.get('[role="status"]');
    expect(review.text()).toContain(
      "nama klien atau lawan transaksi, deskripsi layanan atau barang, nominal bruto",
    );
    await wrapper.get("#klien").setValue("Klien uji");
    await wrapper.get("#deskripsi").setValue("Penjualan kopi");
    await wrapper.get("#nominal").setValue("75000");
    expect(review.text()).not.toContain("Masih perlu diisi atau diperbaiki");
    session.user = { ...session.user!, ai_consent_at: null };
    await flushPromises();
    const create = vi.spyOn(document, "createElement");
    await clickButton("Pilih foto");
    expect(create).not.toHaveBeenCalledWith("input");
    create.mockRestore();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(wrapper.get('[role="alert"]').text()).toContain("Aktifkan persetujuan AI di Profil");
  });

  it("keeps the profile prerequisite and paid-plan link visible together", async () => {
    const { wrapper, clickButton } = await setup(false, true, true);
    expect(wrapper.text()).toContain("Isi status NIB di profil");
    await clickButton("Baca dari foto");
    expect(wrapper.get('a[href="/kuota?alasan=ocr_berbayar"]').exists()).toBe(true);
    expect((wrapper.get("button[type='submit']").element as HTMLButtonElement).disabled).toBe(true);
  });

  it("populates description summary and clears stale invoice_no on subsequent OCR upload", async () => {
    const { wrapper, clickButton, pick } = await setup();
    const upload = vi
      .spyOn(useTransaksiStore(), "unggahStruk")
      .mockResolvedValueOnce({
        image_id: "img-1",
        candidate_fields: {
          amount_idr: 500000,
          tx_date: "2026-12-01",
          client_name: "CV Pertama",
          invoice_no: "INV-001",
          description: "Katering kopi 10 pax",
        },
      })
      .mockResolvedValueOnce({
        image_id: "img-2",
        candidate_fields: {
          amount_idr: 250000,
          tx_date: "2026-12-02",
          client_name: "Mas Budi",
          invoice_no: null,
          description: "Minuman kedai",
        },
      });
    await clickButton("Baca dari foto");
    await pick(new File(["a"], "a.jpg", { type: "image/jpeg" }));
    expect((wrapper.get("#faktur").element as HTMLInputElement).value).toBe("INV-001");
    expect((wrapper.get("#deskripsi").element as HTMLTextAreaElement).value).toBe(
      "Katering kopi 10 pax",
    );

    await pick(new File(["b"], "b.jpg", { type: "image/jpeg" }));
    expect(upload).toHaveBeenCalledTimes(2);
    expect((wrapper.get("#faktur").element as HTMLInputElement).value).toBe("");
    expect((wrapper.get("#deskripsi").element as HTMLTextAreaElement).value).toBe("Minuman kedai");
  });
});
