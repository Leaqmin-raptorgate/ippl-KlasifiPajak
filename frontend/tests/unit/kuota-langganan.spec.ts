/** Subscription purchase on the Kuota page: order, redirect, errors, history. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { ApiFailure } from "@/lib/api";
import KuotaPage from "@/pages/KuotaPage.vue";
import { useKuotaStore } from "@/stores/kuota";

const apiMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: apiMock,
}));

const QUOTAS = {
  month_key: "2026-11",
  timezone: "Asia/Jakarta",
  reset_timestamp_utc: "2026-11-30T17:00:00Z",
  ai_classification: { used: 1, limit: 10, status: "active" },
  assistant_chat: { used: 2, limit: 15, status: "active" },
};
const STATUS = {
  subscription_tier: "gratis",
  paid_flag: false,
  payment_environment: "sandbox",
  valid_until_utc: null,
  valid_until_local: null,
  available_plans: [{ plan_id: "monthly_25k", duration_days: 30, price_idr: 25000 }],
};
const PENDING = {
  order_id: "ord_1",
  plan_id: "monthly_25k",
  amount_idr: 25000,
  status: "pending",
  expires_at_utc: "2099-12-31T00:00:00Z",
  payment_url: "https://gateway.example.com/pay/ord_1",
};

let orders: unknown[] = [];
let status: unknown = STATUS;
let post: (() => Promise<unknown>) | null = null;

function route(path: string, init?: RequestInit): Promise<unknown> {
  if (path === "/quotas") return Promise.resolve(QUOTAS);
  if (path === "/subscriptions/status") return Promise.resolve(status);
  if (path === "/subscriptions/orders" && init?.method === "POST") return post!();
  if (path === "/subscriptions/orders") return Promise.resolve({ items: orders });
  return Promise.reject(new Error(`unexpected ${path}`));
}

const posts = () => apiMock.mock.calls.filter(([, init]) => init?.method === "POST");

// Pages mount a window `pageshow` listener, so every mount is unmounted after its test.
const montados: VueWrapper[] = [];

async function pasang(path = "/kuota") {
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/kuota", name: "kuota", component: KuotaPage },
      { path: "/langganan/kembali", name: "langganan-kembali", component: KuotaPage },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(KuotaPage, { global: { plugins: [pinia, router] } });
  montados.push(wrapper);
  await flushPromises();
  return wrapper;
}

describe("KuotaPage subscription purchase", () => {
  const assign = vi.fn();

  beforeEach(() => {
    orders = [];
    status = STATUS;
    post = null;
    assign.mockReset();
    apiMock.mockReset();
    apiMock.mockImplementation(route);
    vi.stubGlobal("location", { ...window.location, assign });
  });

  afterEach(() => {
    for (const wrapper of montados.splice(0)) wrapper.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("creates one order and redirects to payment_url", async () => {
    post = () => Promise.resolve(PENDING);
    const wrapper = await pasang();
    await wrapper.get(".plan-cta button").trigger("click");
    await flushPromises();
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1].body)).toEqual({ plan_id: "monthly_25k" });
    expect(assign).toHaveBeenCalledWith(PENDING.payment_url);
  });

  it("shows benefits and identifies sandbox pricing from the server", async () => {
    const sandbox = await pasang();
    expect(sandbox.get(".plan-harga").text()).toContain("Rp 25.000 / 30 hari");
    expect(sandbox.get(".plan-harga").text()).toContain("unggah struk OCR dan ekspor PDF");
    expect(sandbox.get(".plan-harga").text()).toContain("Mode uji");

    status = { ...STATUS, payment_environment: "production" };
    const production = await pasang();
    expect(production.get(".plan-harga").text()).not.toContain("Mode uji");
  });

  it("reads quotas, status and orders once when the page and the shell both load", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/kuota", name: "kuota", component: KuotaPage }],
    });
    await router.push("/kuota");
    await router.isReady();
    const wrapper = mount(KuotaPage, { global: { plugins: [pinia, router] } });
    montados.push(wrapper);
    // The shell asks for the same store load while the page is mounting.
    void useKuotaStore().muat();
    await flushPromises();
    const calls = (path: string) => apiMock.mock.calls.filter(([p]) => p === path).length;
    expect(calls("/quotas")).toBe(1);
    expect(calls("/subscriptions/status")).toBe(1);
    expect(calls("/subscriptions/orders")).toBe(1);
  });

  it("shows an empty state, not an error, when quota and status are not found yet", async () => {
    apiMock.mockImplementation((path: string, init?: RequestInit) =>
      path === "/quotas" || path === "/subscriptions/status"
        ? Promise.reject(new ApiFailure(404, "NOT_FOUND", "Belum ada data."))
        : route(path, init),
    );
    const wrapper = await pasang();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Belum ada data.");
    expect(wrapper.text()).not.toContain("Kuota belum tersedia.");
    expect(wrapper.get(".plan-harga .harga").text()).toBe("— / 30 hari");
    expect(wrapper.get(".plan-cta button").attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("Akun belum dimuat");
  });

  it("shows the 503 message inline and does not redirect", async () => {
    // Wording of POST /subscriptions/orders, API spec 5.28 (the webhook 503 differs).
    const pesan = "Pembayaran belum tersedia. Coba lagi.";
    post = () => Promise.reject(new ApiFailure(503, "PAYMENT_GATEWAY_UNAVAILABLE", pesan));
    const wrapper = await pasang();
    await wrapper.get(".plan-cta button").trigger("click");
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toBe(pesan);
    expect(assign).not.toHaveBeenCalled();
  });

  it("explains an order that is no longer pending and re-reads the list", async () => {
    post = () => {
      orders = [{ ...PENDING, status: "settlement", payment_url: undefined }];
      return Promise.resolve({ ...PENDING, status: "settlement", payment_url: undefined });
    };
    const wrapper = await pasang();
    await wrapper.get(".plan-cta button").trigger("click");
    await flushPromises();
    expect(assign).not.toHaveBeenCalled();
    expect(wrapper.get("[role=alert]").text()).toContain("tidak menunggu pembayaran");
    expect(wrapper.text()).toContain("Lunas");
  });

  it("re-reads the order list after a failed create and holds the guard until it ends", async () => {
    post = () =>
      Promise.reject(
        new ApiFailure(503, "PAYMENT_GATEWAY_UNAVAILABLE", "Pembayaran belum tersedia. Coba lagi."),
      );
    const wrapper = await pasang();
    const listCalls = () =>
      apiMock.mock.calls.filter(([p, init]) => p === "/subscriptions/orders" && !init?.method)
        .length;
    const before = listCalls();

    // Hold the re-read so a second click lands while it is still running.
    let releaseList: (value: unknown) => void = () => {};
    apiMock.mockImplementation((path: string, init?: RequestInit) =>
      path === "/subscriptions/orders" && !init?.method && listCalls() > before
        ? new Promise((resolve) => (releaseList = resolve))
        : route(path, init),
    );

    await wrapper.get(".plan-cta button").trigger("click");
    await flushPromises();
    expect(listCalls()).toBe(before + 1);

    // A second order request during the re-read joins the guarded call.
    void useKuotaStore()
      .buatPesanan()
      .catch(() => {});
    await flushPromises();
    expect(posts()).toHaveLength(1);

    releaseList({ items: [] });
    await flushPromises();
    expect(posts()).toHaveLength(1);
    expect(assign).not.toHaveBeenCalled();
    expect(wrapper.get("[role=alert]").text()).toContain("Pembayaran belum tersedia");
    expect(wrapper.get(".plan-cta button").attributes("disabled")).toBeUndefined();
  });

  it("creates one order when two submits overlap", async () => {
    let release: (order: unknown) => void = () => {};
    post = () => new Promise((resolve) => (release = resolve));
    const wrapper = await pasang();
    const button = wrapper.get(".plan-cta button");
    const first = button.trigger("click");
    const second = button.trigger("click");
    await flushPromises();
    expect(posts()).toHaveLength(1);
    expect(button.attributes("disabled")).toBeDefined();
    // The store also joins a call that bypasses the disabled button.
    const kuota = useKuotaStore();
    void kuota.buatPesanan().catch(() => {});
    expect(posts()).toHaveLength(1);

    release(PENDING);
    await Promise.all([first, second]);
    await flushPromises();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(button.attributes("disabled")).toBeDefined();
  });

  it("keeps the button disabled after a successful redirect", async () => {
    post = () => Promise.resolve(PENDING);
    const wrapper = await pasang();
    const button = wrapper.get(".plan-cta button");
    await button.trigger("click");
    await flushPromises();
    expect(assign).toHaveBeenCalledTimes(1);
    expect(button.attributes("disabled")).toBeDefined();
    await button.trigger("click");
    await flushPromises();
    expect(posts()).toHaveLength(1);
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it("says the link is not ready for a pending order without payment_url", async () => {
    post = () => Promise.resolve({ ...PENDING, payment_url: undefined });
    const wrapper = await pasang();
    await wrapper.get(".plan-cta button").trigger("click");
    await flushPromises();
    expect(assign).not.toHaveBeenCalled();
    const teks = wrapper.get("[role=alert]").text();
    expect(teks).toContain("Tautan bayar belum siap");
    expect(teks).not.toContain("tidak menunggu pembayaran");
    expect(wrapper.get(".plan-cta button").attributes("disabled")).toBeUndefined();
  });

  it("renders the order list on the return route", async () => {
    orders = [
      { ...PENDING, order_id: "ord_2", status: "settlement", payment_url: undefined },
      { ...PENDING, order_id: "ord_1", status: "expire", payment_url: undefined },
    ];
    const wrapper = await pasang("/langganan/kembali");
    const text = wrapper.get(".fitur").text();
    expect(text).toContain("ord_2");
    expect(text).toContain("Lunas · Rp");
    expect(text).toContain("ord_1");
    expect(text).toContain("Kedaluwarsa");
    expect(wrapper.text()).toContain("Status dibaca ulang");
  });

  it("shows a failed renewal independently of existing paid access and ignores the provider status query", async () => {
    vi.useFakeTimers();
    status = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_utc: "2026-12-12T00:00:00Z",
    };
    orders = [
      { ...PENDING, order_id: "ord_renewal", status: "fail", payment_url: undefined },
      { ...PENDING, order_id: "ord_old", status: "settlement", payment_url: undefined },
    ];
    const wrapper = await pasang(
      "/langganan/kembali?pesanan=ord_renewal&order_id=ord_renewal&transaction_status=settlement",
    );
    const result = wrapper.get('[aria-label="Status pembayaran"]');
    expect(result.text()).toContain("Gagal");
    expect(result.text()).not.toContain("Lunas");
    expect(wrapper.text()).toContain("12 Desember 2026");
    const reads = apiMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30000);
    expect(apiMock.mock.calls).toHaveLength(reads);
  });

  it.each([
    "/langganan/kembali",
    "/langganan/kembali?order_id=ord_other_account",
    "/langganan/kembali?pesanan=ord_1&order_id=ord_other_account",
    "/langganan/kembali?order_id=ord_1&order_id=ord_1",
  ])("keeps a missing, foreign, or conflicting return neutral (%s)", async (path) => {
    vi.useFakeTimers();
    orders = [{ ...PENDING, status: "settlement", payment_url: undefined }];
    const wrapper = await pasang(path);
    const result = wrapper.get('[aria-label="Status pembayaran"]');
    expect(result.text()).not.toMatch(/Lunas|Gagal|Kedaluwarsa/);
    const reads = apiMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30000);
    expect(apiMock.mock.calls).toHaveLength(reads);
  });

  it("recovers from an order read failure using the manual recheck", async () => {
    orders = [{ ...PENDING, status: "settlement", payment_url: undefined }];
    apiMock.mockImplementation((path: string, init?: RequestInit) =>
      path === "/subscriptions/orders"
        ? Promise.reject(new Error("unavailable"))
        : route(path, init),
    );
    const wrapper = await pasang("/langganan/kembali?pesanan=ord_1&transaction_status=deny");
    const result = wrapper.get('[aria-label="Status pembayaran"]');
    expect(result.text()).toContain("Status pesanan belum dapat dimuat");

    apiMock.mockImplementation(route);
    await result.get("button").trigger("click");
    await flushPromises();
    expect(result.text()).toContain("Status pembayaran: Lunas");
    expect(posts()).toHaveLength(0);
  });

  it("resumes the selected order and offers a retry once it expires", async () => {
    vi.useFakeTimers();
    const otherOrder = {
      ...PENDING,
      order_id: "ord_2",
      payment_url: "https://gateway.example.com/pay/ord_2",
    };
    orders = [otherOrder, PENDING];
    const wrapper = await pasang("/langganan/kembali?pesanan=ord_1");
    const button = () => wrapper.get(".plan-cta button");
    expect(button().text()).toBe("Lanjutkan pembayaran");
    await button().trigger("click");
    expect(assign).toHaveBeenCalledExactlyOnceWith(PENDING.payment_url);
    expect(posts()).toHaveLength(0);

    orders = [otherOrder, { ...PENDING, expires_at_utc: "2000-01-01T00:00:00Z" }];
    await vi.advanceTimersByTimeAsync(3000);
    expect(wrapper.get('[aria-label="Status pembayaran"]').text()).toContain("Kedaluwarsa");
    expect(button().text()).toBe("Coba lagi");
  });

  it("keeps the new order result when an old poll finishes after navigation", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    const wrapper = await pasang("/langganan/kembali?pesanan=ord_1");
    let releaseOldRead: (value: unknown) => void = () => {};
    apiMock.mockImplementationOnce(route);
    apiMock.mockImplementationOnce(route);
    apiMock.mockImplementationOnce(() => new Promise((resolve) => (releaseOldRead = resolve)));
    await vi.advanceTimersByTimeAsync(3000);

    orders = [{ ...PENDING, order_id: "ord_2", status: "fail" }];
    await wrapper.vm.$router.push("/langganan/kembali?pesanan=ord_2");
    await flushPromises();
    releaseOldRead({ items: [PENDING] });
    await flushPromises();

    const reads = apiMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30000);
    expect(wrapper.get('[aria-label="Status pembayaran"]').text()).toContain(
      "Status pembayaran: Gagal",
    );
    expect(apiMock.mock.calls).toHaveLength(reads);
  });

  it("polls a matched order until that order settles", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    const wrapper = await pasang("/langganan/kembali?order_id=ord_1");
    const statusCalls = () =>
      apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(statusCalls()).toBe(1);
    expect(wrapper.text()).toContain("Memeriksa status pembayaran…");

    await vi.advanceTimersByTimeAsync(3000);
    await flushPromises();
    expect(statusCalls()).toBe(2);

    orders = [{ ...PENDING, status: "settlement", payment_url: undefined }];
    status = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_utc: "2026-12-12T00:00:00Z",
    };
    await vi.advanceTimersByTimeAsync(3000);
    await flushPromises();
    expect(statusCalls()).toBe(3);
    expect(wrapper.text()).not.toContain("Memeriksa status pembayaran");

    await vi.advanceTimersByTimeAsync(20000);
    expect(statusCalls()).toBe(3);
  });

  it("stops after four re-reads when payment never arrives", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    await pasang("/langganan/kembali?order_id=ord_1");
    await vi.advanceTimersByTimeAsync(30000);
    await flushPromises();
    const n = apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(n).toBe(5);
  });

  it("clears the timers on unmount", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    const wrapper = await pasang("/langganan/kembali?order_id=ord_1");
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(30000);
    const n = apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(n).toBe(1);
  });

  it("does not poll on the plain /kuota route", async () => {
    vi.useFakeTimers();
    const wrapper = await pasang("/kuota");
    await vi.advanceTimersByTimeAsync(30000);
    const n = apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(n).toBe(1);
    expect(wrapper.text()).not.toContain("Memeriksa status pembayaran");
  });

  it("labels the button by tier and shows the valid-until date when paid", async () => {
    const gratis = await pasang();
    expect(gratis.get(".plan-cta button").text()).toBe("Pilih paket Rp 25.000");
    expect(gratis.text()).not.toContain("Akses aktif sampai");

    status = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_utc: "2026-12-12T00:00:00Z",
    };
    const berbayar = await pasang();
    expect(berbayar.get(".plan-cta button").text()).toBe("Perpanjang 30 hari");
    expect(berbayar.text()).toContain("Akses aktif sampai 12 Desember 2026");
  });

  it("formats the paid-card valid-until date instead of printing the raw ISO string", async () => {
    const iso = "2026-12-02T12:23:31.890050+07:00";
    status = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_local: iso,
      valid_until_utc: "2026-12-02T05:23:31.890050Z",
    };
    const wrapper = await pasang();
    expect(wrapper.text()).toContain("Akses aktif sampai 2 Desember 2026");
    expect(wrapper.text()).not.toContain(iso);
    expect(wrapper.text()).not.toContain("T12:23");
  });

  it("falls back to valid_until_utc and omits the clause when both are missing", async () => {
    status = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_local: null,
      valid_until_utc: "2026-12-02T05:23:31Z",
    };
    const fallback = await pasang();
    expect(fallback.text()).toContain("Akses aktif sampai 2 Desember 2026");

    status = { ...(status as object), valid_until_utc: null };
    const kosong = await pasang();
    expect(kosong.get(".plan-nama").text()).toContain("Akun Berbayar aktif");
    expect(kosong.text()).not.toContain("Akses aktif sampai");
  });

  it("shows the Riwayat pesanan heading only when orders exist", async () => {
    const kosong = await pasang();
    expect(kosong.text()).not.toContain("Riwayat pesanan");
    expect(kosong.find(".fitur-pesanan").exists()).toBe(false);

    orders = [{ ...PENDING, order_id: "ord_1", status: "settlement", payment_url: undefined }];
    const ada = await pasang();
    expect(ada.text()).toContain("Riwayat pesanan");
    expect(ada.find(".fitur-pesanan").exists()).toBe(true);
  });

  it("keeps polling a renewing paid user until the pending order settles", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    const paid = {
      ...STATUS,
      subscription_tier: "berbayar",
      paid_flag: true,
      valid_until_utc: "2026-12-12T00:00:00Z",
    };
    status = paid;
    orders = [{ ...PENDING }];
    const wrapper = await pasang("/langganan/kembali?order_id=ord_1");
    const statusCalls = () =>
      apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(wrapper.text()).toContain("Memeriksa status pembayaran…");
    await vi.advanceTimersByTimeAsync(3000);
    await flushPromises();
    expect(statusCalls()).toBe(2);

    orders = [{ ...PENDING, status: "settlement", payment_url: undefined }];
    status = { ...paid, valid_until_utc: "2027-01-11T00:00:00Z" };
    await vi.advanceTimersByTimeAsync(3000);
    await flushPromises();
    expect(statusCalls()).toBe(3);
    expect(wrapper.text()).not.toContain("Memeriksa status pembayaran");
    await vi.advanceTimersByTimeAsync(20000);
    expect(statusCalls()).toBe(3);
  });

  it("says the payment is not confirmed yet when the re-reads run out", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    const wrapper = await pasang("/langganan/kembali?order_id=ord_1");
    await vi.advanceTimersByTimeAsync(30000);
    await flushPromises();
    expect(wrapper.text()).not.toContain("Memeriksa status pembayaran");
    expect(wrapper.text()).toContain("Status belum berubah. Periksa lagi nanti.");
  });

  it("starts no timer when the page unmounts during the first read", async () => {
    vi.useFakeTimers();
    orders = [PENDING];
    let release: (value: unknown) => void = () => {};
    apiMock.mockImplementation((path: string, init?: RequestInit) =>
      path === "/quotas" ? new Promise((resolve) => (release = resolve)) : route(path, init),
    );
    const pinia = createPinia();
    setActivePinia(pinia);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/langganan/kembali", name: "langganan-kembali", component: KuotaPage }],
    });
    await router.push("/langganan/kembali?order_id=ord_1");
    await router.isReady();
    const wrapper = mount(KuotaPage, { global: { plugins: [pinia, router] } });
    montados.push(wrapper);
    wrapper.unmount();
    release(QUOTAS);
    await flushPromises();
    await vi.advanceTimersByTimeAsync(30000);
    const n = apiMock.mock.calls.filter(([path]) => path === "/subscriptions/status").length;
    expect(n).toBe(1);
  });

  it("releases the order guard when the page returns from the back/forward cache", async () => {
    post = () => Promise.resolve(PENDING);
    const wrapper = await pasang();
    const button = wrapper.get(".plan-cta button");
    await button.trigger("click");
    await flushPromises();
    expect(button.attributes("disabled")).toBeDefined();
    const statusBefore = apiMock.mock.calls.filter(([p]) => p === "/subscriptions/status").length;
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    await flushPromises();
    expect(button.attributes("disabled")).toBeUndefined();
    const statusAfter = apiMock.mock.calls.filter(([p]) => p === "/subscriptions/status").length;
    expect(statusAfter).toBe(statusBefore + 1);
    await button.trigger("click");
    await flushPromises();
    expect(posts()).toHaveLength(2);
  });

  describe("paid-only receipt upload notice", () => {
    it("shows one Indonesian notice above the plans when ?alasan=ocr_berbayar", async () => {
      const wrapper = await pasang("/kuota?alasan=ocr_berbayar");
      const notices = wrapper.findAll(".alasan-notice");
      expect(notices).toHaveLength(1);
      expect(notices[0].attributes("role")).toBe("status");
      expect(notices[0].text()).toContain("Unggah struk hanya untuk akun berbayar aktif");
      const plans = wrapper.get(".plans");
      expect(
        notices[0].element.compareDocumentPosition(plans.element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("hides the notice for an already paid account even when ?alasan=ocr_berbayar", async () => {
      status = {
        ...STATUS,
        subscription_tier: "berbayar",
        paid_flag: true,
        valid_until_utc: "2026-12-12T00:00:00Z",
      };
      const wrapper = await pasang("/kuota?alasan=ocr_berbayar");
      expect(wrapper.find(".alasan-notice").exists()).toBe(false);
      expect(wrapper.text()).not.toContain("Unggah struk hanya untuk akun berbayar aktif");
    });

    it("shows no notice when ?alasan is absent", async () => {
      const wrapper = await pasang("/kuota");
      expect(wrapper.find(".alasan-notice").exists()).toBe(false);
      expect(wrapper.find("[role=status]").exists()).toBe(false);
      expect(wrapper.text()).not.toContain("Unggah struk hanya untuk akun berbayar aktif");
    });

    it("shows no notice and never renders the query value when ?alasan is unknown", async () => {
      const wrapper = await pasang("/kuota?alasan=nilai_asing_123");
      expect(wrapper.find(".alasan-notice").exists()).toBe(false);
      expect(wrapper.find("[role=status]").exists()).toBe(false);
      expect(wrapper.text()).not.toContain("Unggah struk hanya untuk akun berbayar aktif");
      expect(wrapper.text()).not.toContain("nilai_asing_123");
    });
  });
});

describe("useKuotaStore.muat", () => {
  it("a forced read starts a fresh request even while a plain read is in flight", async () => {
    setActivePinia(createPinia());
    const releases: Array<(v: unknown) => void> = [];
    apiMock.mockImplementation((path: string) => {
      if (path === "/quotas") return new Promise((resolve) => releases.push(resolve));
      return Promise.resolve(path === "/subscriptions/status" ? STATUS : { items: [] });
    });
    const store = useKuotaStore();
    const first = store.muat();
    const joined = store.muat();
    const forced = store.muat(true);
    releases.forEach((release) => release(QUOTAS));
    await Promise.all([first, joined, forced]);
    // The plain call joined the first read; the forced call made its own.
    expect(apiMock.mock.calls.filter(([p]) => p === "/quotas").length).toBe(2);
    apiMock.mockReset();
  });

  it("shows explicit used and remaining quota counts", async () => {
    apiMock.mockImplementation(route);
    orders = [];
    status = STATUS;
    const wrapper = await pasang();
    expect(wrapper.text()).toContain("terpakai dari 15 jawaban asisten");
    expect(wrapper.text()).toContain("sisa 13");
    expect(wrapper.text()).toContain("terpakai dari 10 klasifikasi AI");
    expect(wrapper.text()).toContain("sisa 9");
    apiMock.mockReset();
  });
});
