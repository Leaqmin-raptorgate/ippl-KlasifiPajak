/** Cookie session. Theme stays on this device; the account does not. */
import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { ApiFailure, api } from "@/lib/api";
import type { Me } from "@/lib/wire";
import { usePanduanStore } from "@/stores/panduan";
import { useProfilStore } from "@/stores/profil";
import { usePajakStore } from "@/stores/pajak";
import { useTransaksiStore } from "@/stores/transaksi";
import { useKuotaStore } from "@/stores/kuota";

export type Theme = "light" | "dark";

const THEME_KEY = "kp-theme";

export const useSessionStore = defineStore("session", () => {
  const user = ref<Me | null>(null);
  const siap = ref(false);
  const sesiBerakhir = ref(false);
  const pesan = ref("");
  const galatMuat = ref(false);
  const theme = ref<Theme>(readTheme());
  let muatJanji: Promise<void> | null = null;
  let generasi = 0;

  /** Derived from the account, so it can never disagree with `user.ai_consent_at`. */
  const persetujuanAi = computed(() => Boolean(user.value?.ai_consent_at));
  const tampilanNama = computed(() => user.value?.username ?? "");
  const inisial = computed(() => tampilanNama.value.trim().charAt(0).toUpperCase() || "?");

  function bersihkanAkun() {
    generasi += 1;
    muatJanji = null;
    useProfilStore().bersihkan();
    usePanduanStore().bersihkan();
    usePajakStore().bersihkan();
    useTransaksiStore().bersihkan();
    useKuotaStore().bersihkan();
  }

  async function muat() {
    if (siap.value) return;
    if (muatJanji) return muatJanji;
    const saatIni = generasi;
    let permintaan!: Promise<void>;
    permintaan = (async () => {
      try {
        const hasil = await api<Me>("/auth/me");
        if (saatIni !== generasi) return;
        user.value = hasil;
        galatMuat.value = false;
        sesiBerakhir.value = false;
      } catch (error) {
        if (saatIni !== generasi) return;
        user.value = null;
        galatMuat.value = !(error instanceof ApiFailure && error.status === 401);
        if (
          error instanceof ApiFailure &&
          (error.code === "session_expired" || error.code === "session_revoked")
        ) {
          sesiBerakhir.value = true;
        }
      } finally {
        if (saatIni === generasi) siap.value = true;
        if (muatJanji === permintaan) muatJanji = null;
      }
    })();
    muatJanji = permintaan;
    return permintaan;
  }

  function jatuh(code: string) {
    user.value = null;
    galatMuat.value = false;
    bersihkanAkun();
    siap.value = true;
    sesiBerakhir.value = code === "session_expired" || code === "session_revoked";
  }

  async function masuk(identifier: string, password: string) {
    pesan.value = "";
    await api("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
    bersihkanAkun();
    siap.value = false;
    sesiBerakhir.value = false;
    await muat();
  }

  async function daftar(email: string, username: string, password: string) {
    pesan.value = "";
    await api("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, username, password }),
    });
  }

  async function verifikasiSurel(token: string) {
    return api<{ message: string }>("/auth/email-verification/confirm", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  async function kirimUlangVerifikasi(email: string) {
    return api<{ message: string }>("/auth/email-verification/resend", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async function keluar() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* a dead cookie still leaves the shell */
    }
    user.value = null;
    bersihkanAkun();
    siap.value = true;
    galatMuat.value = false;
    sesiBerakhir.value = false;
  }

  async function aturPersetujuanAi(consent: boolean) {
    const body = await api<{ consent: boolean; ai_consent_at: string | null }>("/ai-consent", {
      method: "PUT",
      body: JSON.stringify({ consent }),
    });
    if (user.value) {
      user.value.ai_consent_at = body.ai_consent_at;
    }
  }

  async function mintaReset(email: string) {
    return api<{ message: string }>("/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  }

  async function konfirmasiReset(token: string, newPassword: string) {
    return api<{ message: string }>("/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify({ token, new_password: newPassword }),
    });
  }

  function setTheme(next: Theme) {
    theme.value = next;
    // Switch every colour in one frame. Animating backgrounds across a theme flip
    // shows a light surface under dark ink for the length of the transition.
    const root = document.documentElement;
    root.classList.add("theme-switch");
    window.setTimeout(() => root.classList.remove("theme-switch"), 60);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* private mode: appearance simply does not persist */
    }
  }

  function toggleTheme() {
    setTheme(theme.value === "dark" ? "light" : "dark");
  }

  return {
    user,
    siap,
    sesiBerakhir,
    pesan,
    galatMuat,
    persetujuanAi,
    theme,
    tampilanNama,
    inisial,
    muat,
    jatuh,
    masuk,
    daftar,
    verifikasiSurel,
    kirimUlangVerifikasi,
    keluar,
    mintaReset,
    konfirmasiReset,
    aturPersetujuanAi,
    setTheme,
    toggleTheme,
  };
});

function readTheme(): Theme {
  const attr = document.documentElement.dataset.theme;
  return attr === "dark" ? "dark" : "light";
}

export function watchSystemTheme() {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", (e) => {
    try {
      if (localStorage.getItem(THEME_KEY)) return;
    } catch {
      /* ignore */
    }
    document.documentElement.dataset.theme = e.matches ? "dark" : "light";
  });
}
