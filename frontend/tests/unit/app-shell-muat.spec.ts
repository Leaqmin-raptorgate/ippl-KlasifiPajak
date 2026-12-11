/** The workspace shell loads quota, profile and dashboard once, and survives a failed profile read. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { ApiFailure } from "@/lib/api";
import AppShell from "@/components/app/AppShell.vue";

const apiMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: apiMock,
}));

const paths = () => apiMock.mock.calls.map(([path]) => String(path));

async function pasang(profileError: ApiFailure) {
  apiMock.mockImplementation((path: string) => {
    if (path.startsWith("/profiles/")) return Promise.reject(profileError);
    return Promise.reject(new ApiFailure(503, "UNAVAILABLE", "Belum tersedia."));
  });
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: { template: "<p>halaman</p>" } }],
  });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(AppShell, {
    global: {
      plugins: [pinia, router],
      stubs: { AppSidebar: true, AppTopBar: true, AppTabBar: true },
    },
  });
  await flushPromises();
  return wrapper;
}

describe("AppShell first loads", () => {
  afterEach(() => apiMock.mockReset());

  it("still asks for the dashboard when the profile read fails with a server error", async () => {
    const wrapper = await pasang(new ApiFailure(503, "SERVICE_UNAVAILABLE", "Layanan sibuk."));
    expect(paths().some((p) => p.startsWith("/tax/dashboard"))).toBe(true);
    wrapper.unmount();
  });

  it("skips the dashboard when the profile does not exist yet", async () => {
    const wrapper = await pasang(new ApiFailure(404, "PROFILE_NOT_FOUND", "Profil belum ada."));
    expect(paths().some((p) => p.startsWith("/tax/dashboard"))).toBe(false);
    wrapper.unmount();
  });

  it("swaps mounted page components across SPA route transitions without stalling", async () => {
    apiMock.mockResolvedValue({ ok: true });
    const pinia = createPinia();
    setActivePinia(pinia);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: "/transaksi/baru",
          meta: { title: "Tambah transaksi" },
          component: { template: "<div class='page'>Halaman Baru</div>" },
        },
        {
          path: "/transaksi/:id",
          meta: { title: "Hasil klasifikasi" },
          component: { template: "<div class='page'>Halaman Klasifikasi</div>" },
        },
        {
          path: "/transaksi",
          meta: { title: "Transaksi" },
          component: { template: "<div class='page'>Halaman Daftar</div>" },
        },
      ],
    });
    await router.push("/transaksi/baru");
    await router.isReady();
    const wrapper = mount(AppShell, {
      global: {
        plugins: [pinia, router],
        stubs: { AppSiteHeader: true, AppSiteFooter: true },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("Halaman Baru");

    await router.push({ path: "/transaksi/tx_01M9", query: { tersimpan: "1" } });
    await flushPromises();
    expect(wrapper.text()).toContain("Halaman Klasifikasi");
    expect(wrapper.text()).not.toContain("Halaman Baru");

    await router.push("/transaksi");
    await flushPromises();
    expect(wrapper.text()).toContain("Halaman Daftar");
    expect(wrapper.text()).not.toContain("Halaman Klasifikasi");
    wrapper.unmount();
  });
});
