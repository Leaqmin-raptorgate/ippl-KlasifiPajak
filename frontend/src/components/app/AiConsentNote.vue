<script setup lang="ts">
/** Explicit AI processing choice for the assistant and receipt upload (FR-27). */
import { ref } from "vue";
import { ApiFailure } from "@/lib/api";
import { useSessionStore } from "@/stores/session";
import AppButton from "@/components/ui/AppButton.vue";

const session = useSessionStore();
withDefaults(defineProps<{ ringkas?: boolean }>(), { ringkas: false });
const sibuk = ref(false);
const pesan = ref("");
const tampilkanKetentuan = ref(false);

const TEKS_PERSETUJUAN = [
  "Saya menyetujui pengiriman data ke layanan AI di luar aplikasi, hanya untuk fitur yang saya pakai:",
  "• Klasifikasi: deskripsi transaksi, nominal, nama klien (hanya jika berbentuk badan usaha), status NIB, kode KBLI, dan kategori transaksi sebelumnya.",
  "• Baca struk (OCR): seluruh foto struk, termasuk apa pun yang tercetak di dalamnya. Metadata foto dihapus.",
  "• Asisten: pertanyaan yang saya ketik, serta tanggal, nominal dan kategori transaksi, data profil pajak (termasuk status pasangan dan angka peredaran), dan ringkasan bulanan. Deskripsi transaksi, nomor faktur dan nama klien tidak dikirim ke asisten.",
  "Saya dapat mencabut persetujuan kapan saja di Profil. Fitur AI tidak dapat dipakai tanpa persetujuan ini.",
].join("\n");

async function ubah(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const next = input.checked;
  if (next) {
    input.checked = false;
    pesan.value = "";
    tampilkanKetentuan.value = true;
    return;
  }
  await simpan(false);
  input.checked = session.persetujuanAi;
}

async function simpan(next: boolean) {
  sibuk.value = true;
  pesan.value = "";
  try {
    await session.aturPersetujuanAi(next);
    tampilkanKetentuan.value = false;
  } catch (error) {
    pesan.value = error instanceof ApiFailure ? error.message : "Persetujuan belum tersimpan.";
  } finally {
    sibuk.value = false;
  }
}
</script>

<template>
  <div class="catatan">
    <p
      v-if="ringkas"
      class="pesan ringkas"
      :class="session.persetujuanAi ? 'ringkas-aktif' : 'ringkas-mati'"
    >
      <span class="dot" aria-hidden="true" />
      <span>
        AI bersifat opsional.
        {{
          session.persetujuanAi
            ? "Persetujuan AI aktif."
            : "Aktifkan persetujuan untuk memakai fitur AI."
        }}
        <RouterLink class="tautan" to="/profil#privasi-ai"
          >Buka pengaturan privasi dan AI</RouterLink
        >
      </span>
    </p>
    <template v-else>
      <label class="pilihan">
        <input
          type="checkbox"
          role="switch"
          :checked="session.persetujuanAi"
          :disabled="sibuk"
          :aria-expanded="tampilkanKetentuan"
          aria-controls="ketentuan-ai"
          @change="ubah"
        />
        <span>Izinkan penggunaan AI</span>
      </label>
      <p class="pesan" :class="session.persetujuanAi ? 'status-aktif' : 'status-mati'">
        {{
          session.persetujuanAi ? "AI aktif." : "AI tidak aktif. Pencatatan manual tetap tersedia."
        }}
      </p>
      <div
        v-if="tampilkanKetentuan"
        id="ketentuan-ai"
        class="ketentuan"
        role="region"
        aria-label="Ketentuan penggunaan AI"
      >
        <p class="naskah">{{ TEKS_PERSETUJUAN }}</p>
        <div class="aksi">
          <AppButton
            data-testid="batal-consent"
            variant="outline"
            :disabled="sibuk"
            @click="tampilkanKetentuan = false"
            >Batal</AppButton
          >
          <AppButton
            data-testid="setuju-consent"
            variant="primary"
            :disabled="sibuk"
            @click="simpan(true)"
            >Saya setuju</AppButton
          >
        </div>
      </div>
    </template>
    <p v-if="pesan" class="pesan pesan-galat" role="alert">{{ pesan }}</p>
  </div>
</template>

<style scoped>
.catatan {
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
}

.pilihan {
  display: flex;
  align-items: flex-start;
  gap: var(--s-2);
  font: var(--t-body-sm);
  color: var(--ink-2);
  cursor: pointer;
  line-height: 1.4;
}

.pilihan input {
  appearance: none;
  width: 2.75rem;
  height: 1.5rem;
  margin: 0;
  flex: none;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--r-full);
  background: var(--surface);
  position: relative;
  cursor: pointer;
  transition:
    background-color var(--t-fast) var(--ease-out-soft),
    border-color var(--t-fast) var(--ease-out-soft);
}

.pilihan input::before {
  content: "";
  position: absolute;
  top: 0.125rem;
  left: 0.125rem;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: var(--r-full);
  background: var(--ink-2);
  transition:
    transform var(--t-base) var(--ease-out-soft),
    background-color var(--t-fast) var(--ease-out-soft);
}

.pilihan input:checked {
  background: var(--accent);
  border-color: var(--accent);
}
.pilihan input:checked::before {
  transform: translateX(1.25rem);
  background: var(--accent-ink);
}
.pilihan input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.pilihan input:disabled {
  opacity: 0.5;
  cursor: wait;
}

.naskah {
  white-space: pre-line;
}

.ketentuan {
  display: flex;
  flex-direction: column;
  gap: var(--s-3);
  font: var(--t-body-sm);
  color: var(--ink-2);
}
.aksi {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}

.pesan {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.45;
}

.ringkas {
  display: flex;
  align-items: baseline;
  gap: var(--s-2);
}

.dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: var(--r-full);
  flex: none;
  transform: translateY(-0.0625rem);
}

.ringkas-aktif .dot {
  background: var(--accent);
}

.ringkas-mati {
  color: var(--warn-ink);
}

.ringkas-mati .dot {
  background: var(--warn-ink);
}

.status-aktif {
  color: var(--accent-soft-ink);
}

.status-mati {
  color: var(--ink-2);
}

.pesan-galat {
  color: var(--cat-ask-ink);
}

.tautan {
  color: var(--accent);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.tautan:hover {
  color: var(--accent-hover);
}
</style>
