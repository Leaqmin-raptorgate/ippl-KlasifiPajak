import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { CAPABILITIES } from "@/lib/capabilities";
import { useSessionStore } from "@/stores/session";
import { useProfilStore } from "@/stores/profil";
import { safeDestination } from "@/lib/flow";

const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "landing",
    component: () => import("@/pages/LandingPage.vue"),
    meta: { bare: true },
  },
  {
    path: "/masuk",
    name: "masuk",
    component: () => import("@/pages/MasukPage.vue"),
    meta: { bare: true },
  },
  // The reset flow calls /auth/password-reset, so the view is only routed while
  // that path exists. A stale bookmark then falls through to the catch-all.
  ...(CAPABILITIES.passwordReset
    ? [
        {
          path: "/atur-ulang",
          name: "atur-ulang",
          component: () => import("@/pages/AturUlangPage.vue"),
          meta: { bare: true, title: "Atur ulang kata sandi" },
        } satisfies RouteRecordRaw,
      ]
    : []),
  {
    path: "/verifikasi-surel",
    name: "verifikasi-surel",
    component: () => import("@/pages/VerifikasiSurelPage.vue"),
    meta: { bare: true, title: "Verifikasi surel" },
  },
  {
    path: "/pemeriksaan-akun",
    name: "pemeriksaan-akun",
    component: () => import("@/pages/PemeriksaanAkunPage.vue"),
    meta: { bare: true, title: "Periksa akun" },
  },
  {
    path: "/dasbor",
    name: "dasbor",
    component: () => import("@/pages/DasborPage.vue"),
    meta: { title: "Pajak" },
  },
  {
    path: "/transaksi",
    name: "transaksi",
    component: () => import("@/pages/TransaksiPage.vue"),
    meta: { title: "Transaksi" },
  },
  {
    path: "/transaksi/baru",
    name: "transaksi-baru",
    component: () => import("@/pages/TransaksiBaruPage.vue"),
    meta: { title: "Tambah transaksi" },
  },
  {
    path: "/transaksi/:id",
    name: "klasifikasi",
    component: () => import("@/pages/KlasifikasiPage.vue"),
    meta: { title: "Hasil klasifikasi" },
  },
  {
    path: "/asisten",
    name: "asisten",
    component: () => import("@/pages/AsistenPage.vue"),
    meta: { title: "Asisten" },
  },
  {
    path: "/kuota",
    name: "kuota",
    component: () => import("@/pages/KuotaPage.vue"),
    meta: { title: "Kuota dan langganan" },
  },
  {
    path: "/langganan/kembali",
    name: "langganan-kembali",
    component: () => import("@/pages/KuotaPage.vue"),
    meta: { title: "Kuota dan langganan" },
  },
  {
    path: "/profil",
    name: "profil",
    component: () => import("@/pages/ProfilPage.vue"),
    meta: { title: "Profil" },
  },
  { path: "/:pathMatch(.*)*", redirect: "/dasbor" },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, _from, saved) {
    if (saved) return saved;
    if (to.name === "atur-ulang" || to.name === "verifikasi-surel") return { top: 0 };
    if (to.hash) return { el: to.hash, behavior: "smooth" };
    return { top: 0 };
  },
});

router.beforeEach(async (to) => {
  if (to.meta.bare && !["landing", "masuk"].includes(String(to.name))) return true;
  const session = useSessionStore();
  await session.muat();
  if (session.galatMuat) return { name: "pemeriksaan-akun", query: { lanjut: to.fullPath } };
  if (!session.user) {
    if (to.meta.bare) return true;
    return {
      name: "masuk",
      query: session.sesiBerakhir
        ? { sesi: "berakhir", lanjut: to.fullPath }
        : { lanjut: to.fullPath },
    };
  }
  if (to.name === "langganan-kembali") return true;
  const profil = useProfilStore();
  await profil.muat();
  if (profil.pesan) return { name: "pemeriksaan-akun", query: { lanjut: to.fullPath } };
  const siap = !!profil.profile?.nib_status;
  if (!siap && to.name !== "profil") {
    return {
      name: "profil",
      query: {
        onboarding: "1",
        lanjut: safeDestination(to.meta.bare ? to.query.lanjut : to.fullPath),
      },
    };
  }
  if (to.meta.bare) return safeDestination(to.query.lanjut);
  return true;
});

router.afterEach((to) => {
  const t = to.meta.title as string | undefined;
  document.title = t ? `${t} · KlasifiPajak` : "KlasifiPajak — Kertas Kerja Pajak UMKM";
});
