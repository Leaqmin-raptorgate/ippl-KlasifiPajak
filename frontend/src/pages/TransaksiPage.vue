<script setup lang="ts">
/** Ledger screen: every captured transaction, searchable and filterable in place. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppButton from "@/components/ui/AppButton.vue";
import AppCard from "@/components/ui/AppCard.vue";
import AppField from "@/components/ui/AppField.vue";
import AppIcon from "@/components/ui/AppIcon.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppSegmented from "@/components/ui/AppSegmented.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import AppSheet from "@/components/ui/AppSheet.vue";
import TransactionLedger from "@/components/app/TransactionLedger.vue";
import WorkpaperNote from "@/components/app/WorkpaperNote.vue";
import { ApiFailure } from "@/lib/api";
import { CAPABILITIES } from "@/lib/capabilities";
import { KATEGORI_LABEL, KATEGORI_RINGKAS, type Kategori } from "@/lib/domain";
import { useTransaksiStore } from "@/stores/transaksi";
import { bulanTahun, rupiah } from "@/lib/format";

const store = useTransaksiStore();
const router = useRouter();
const route = useRoute();

const cari = ref("");
const kategori = ref("all");
const bulan = ref("all");
const galat = ref("");
const infoPesan = ref("");
let cariTimer: ReturnType<typeof setTimeout> | null = null;

const sheetKlasifikasiBuka = ref(false);
const sertakanManual = ref(false);
const sedangKlasifikasi = ref(false);

const kategoriOpsi = computed(() => [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Perlu klarifikasi" },
  ...(Object.keys(KATEGORI_LABEL) as Kategori[]).map((k) => ({
    value: k,
    label: KATEGORI_RINGKAS[k],
  })),
]);

const bulanOpsi = [
  { value: "all", label: "Semua bulan" },
  ...Array.from({ length: 12 }, (_, i) => {
    const key = `2026-${String(i + 1).padStart(2, "0")}`;
    return { value: key, label: bulanTahun(`${key}-01`) };
  }),
];

const hasil = computed(() =>
  store.items.filter((row) => {
    if (kategori.value === "all") return true;
    if (kategori.value === "pending") return Boolean(row.classification?.requires_clarification);
    return row.category === kategori.value;
  }),
);

const totalHasil = computed(() => hasil.value.reduce((sum, row) => sum + row.amount_idr, 0));

const adaFilter = computed(
  () => cari.value !== "" || kategori.value !== "all" || bulan.value !== "all",
);

const manualRows = computed(() =>
  hasil.value.filter((r) => r.source === "user_clarification" || r.source === "user_override"),
);
const manualCount = computed(() => manualRows.value.length);

const targetRows = computed(() => {
  if (sertakanManual.value) return hasil.value;
  return hasil.value.filter(
    (r) => r.source !== "user_clarification" && r.source !== "user_override",
  );
});

async function muat() {
  galat.value = "";
  try {
    await store.muat({
      client_name: cari.value.trim() || undefined,
      month: bulan.value === "all" ? undefined : bulan.value,
    });
  } catch (error) {
    galat.value = error instanceof ApiFailure ? error.message : "Daftar gagal dimuat.";
  }
}

function bersihkanFilter() {
  if (cariTimer) {
    clearTimeout(cariTimer);
    cariTimer = null;
  }
  cari.value = "";
  kategori.value = "all";
  bulan.value = "all";
  void muat();
}

watch(cari, () => {
  if (cariTimer) clearTimeout(cariTimer);
  cariTimer = setTimeout(() => {
    cariTimer = null;
    void muat();
  }, 300);
});

onBeforeUnmount(() => {
  if (cariTimer) {
    clearTimeout(cariTimer);
    cariTimer = null;
  }
});

function bukaKlasifikasiUlang() {
  infoPesan.value = "";
  galat.value = "";
  sertakanManual.value = false;
  sheetKlasifikasiBuka.value = true;
}

function tutupKlasifikasiUlang() {
  sheetKlasifikasiBuka.value = false;
}

async function jalankanKlasifikasiUlang() {
  galat.value = "";
  infoPesan.value = "";
  const ids = targetRows.value.map((row) => row.id);
  if (ids.length === 0) {
    sheetKlasifikasiBuka.value = false;
    return;
  }
  sedangKlasifikasi.value = true;
  try {
    const res = await store.klasifikasiUlang(ids);
    sheetKlasifikasiBuka.value = false;
    await muat();
    const count = res?.reclassified_count ?? ids.length;
    infoPesan.value = `${count} transaksi berhasil diklasifikasi ulang.`;
  } catch (error) {
    galat.value = error instanceof ApiFailure ? error.message : "Klasifikasi ulang gagal.";
  } finally {
    sedangKlasifikasi.value = false;
  }
}

onMounted(() => {
  if (route.query.kategori && typeof route.query.kategori === "string") {
    kategori.value = route.query.kategori;
  }
  void muat();
});

function goto(id: string) {
  router.push(`/transaksi/${id}`);
}
</script>

<template>
  <div class="page">
    <header class="lede">
      <p class="sub">Catatan pemasukan dan hasil klasifikasi pajak.</p>
      <div class="acts">
        <AppButton
          v-if="CAPABILITIES.reclassifyAll"
          variant="outline"
          class="ekspor"
          icon="tukar"
          :disabled="hasil.length === 0"
          @click="bukaKlasifikasiUlang"
        >
          <span class="ekspor-label">Klasifikasi ulang</span>
        </AppButton>
        <AppButton to="/transaksi/baru" variant="primary" icon="tambah">
          Tambah transaksi
        </AppButton>
      </div>
    </header>

    <p v-if="galat" class="sub" role="alert">{{ galat }}</p>
    <p v-if="infoPesan" class="info-pesan" role="status">{{ infoPesan }}</p>

    <AppCard flush>
      <div class="filter">
        <AppField label="Cari transaksi" for-id="cari" class="filter-search">
          <AppInput
            id="cari"
            v-model="cari"
            placeholder="Cari nama klien…"
            @keydown.enter.prevent="muat()"
          >
            <template #pre><AppIcon name="search" :size="16" /></template>
          </AppInput>
        </AppField>

        <AppField label="Bulan" for-id="bulan">
          <AppSelect
            id="bulan"
            v-model="bulan"
            :options="bulanOpsi"
            @update:model-value="() => muat()"
          />
        </AppField>

        <!-- Wide screens: one segmented row. Narrow screens: a select, so five
             category names never need a sideways scroll. Only one is shown. -->
        <div class="kat">
          <p class="u-label kat-wide">Kategori</p>
          <div class="kat-wide">
            <AppSegmented
              class="kat-seg"
              v-model="kategori"
              :options="kategoriOpsi"
              aria-label="Saring menurut kategori"
            />
          </div>
          <AppField label="Kategori" for-id="kategori" class="kat-narrow">
            <AppSelect id="kategori" v-model="kategori" :options="kategoriOpsi" />
          </AppField>
        </div>
      </div>
    </AppCard>

    <section aria-label="Daftar transaksi">
      <div class="baris-atasan">
        <p class="count">
          Menampilkan {{ hasil.length }} dari
          {{ store.pagination?.total_items ?? hasil.length }} transaksi
          <template v-if="hasil.length">
            <span class="sep" aria-hidden="true">·</span>
            <span class="jumlah figure">{{ rupiah(totalHasil) }}</span>
          </template>
        </p>
        <AppButton v-if="adaFilter" variant="ghost" icon="tutup" @click="bersihkanFilter">
          Bersihkan filter
        </AppButton>
      </div>

      <TransactionLedger
        :rows="hasil"
        :empty-text="
          adaFilter
            ? 'Tidak ada transaksi yang cocok dengan filter ini.'
            : 'Belum ada transaksi tercatat. Gunakan tombol Tambah transaksi untuk mencatat pemasukan pertama Anda.'
        "
        @open="goto"
      />
      <div v-if="store.pagination && store.pagination.total_pages > 1" class="baris-atasan">
        <AppButton
          variant="ghost"
          :disabled="store.pagination.current_page <= 1"
          @click="
            store.muat({
              page: store.pagination.current_page - 1,
              month: bulan === 'all' ? undefined : bulan,
              client_name: cari.trim() || undefined,
            })
          "
        >
          Sebelumnya
        </AppButton>
        <p class="count">
          Halaman {{ store.pagination.current_page }} dari {{ store.pagination.total_pages }}
        </p>
        <AppButton
          variant="ghost"
          :disabled="store.pagination.current_page >= store.pagination.total_pages"
          @click="
            store.muat({
              page: store.pagination.current_page + 1,
              month: bulan === 'all' ? undefined : bulan,
              client_name: cari.trim() || undefined,
            })
          "
        >
          Berikutnya
        </AppButton>
      </div>
    </section>

    <WorkpaperNote />

    <AppSheet
      v-model:open="sheetKlasifikasiBuka"
      title="Klasifikasi ulang transaksi?"
      subtitle="Menjalankan kembali aturan kata kunci untuk transaksi pada filter ini."
      @close="tutupKlasifikasiUlang"
    >
      <div class="sheet-fields">
        <p class="sheet-teks">
          Ditemukan <strong>{{ hasil.length }}</strong> transaksi pada filter yang aktif saat ini.
        </p>
        <div v-if="manualCount > 0" class="sheet-warn">
          <p class="sheet-teks">
            Terdapat <strong>{{ manualCount }}</strong> transaksi yang telah ditetapkan manual
            (klarifikasi atau override).
          </p>
          <label class="opt-label">
            <input v-model="sertakanManual" type="checkbox" />
            <span
              >Sertakan transaksi manual (pilihan manual Anda sebelumnya akan ditimpa aturan)</span
            >
          </label>
        </div>
        <p v-else class="sheet-subteks">
          Aturan kata kunci akan dijalankan ulang untuk
          <strong>{{ targetRows.length }}</strong> transaksi.
        </p>
      </div>

      <template #footer>
        <div class="sheet-aksi">
          <AppButton variant="ghost" @click="tutupKlasifikasiUlang">Batal</AppButton>
          <AppButton
            variant="primary"
            icon="tukar"
            :disabled="sedangKlasifikasi || targetRows.length === 0"
            @click="jalankanKlasifikasiUlang"
          >
            {{ sedangKlasifikasi ? "Memproses…" : `Klasifikasi ulang (${targetRows.length})` }}
          </AppButton>
        </div>
      </template>
    </AppSheet>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--s-6);
  max-width: var(--canvas-max);
  margin-inline: auto;
}

.lede {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--s-4);
  flex-wrap: wrap;
}

.sub {
  font: var(--t-body);
  color: var(--ink-2);
  max-width: 34rem;
}

.info-pesan {
  padding: var(--s-3) var(--s-4);
  border-radius: var(--r-md);
  background: var(--cat-usaha-bg);
  color: var(--cat-usaha-ink);
  border: 1px solid var(--cat-usaha-line);
  font: var(--t-body-sm);
  font-weight: 500;
}

.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-3);
}

/* Content-sized basis, so two actions stack on a phone instead of pushing the
   page sideways. */
.acts > * {
  flex: 1 1 auto;
}

@media (max-width: 359px) {
  .acts > .ekspor {
    flex: 0 0 auto;
    width: 2.75rem;
    padding-inline: 0;
    justify-content: center;
  }

  .ekspor-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}

@media (min-width: 640px) {
  .acts > * {
    flex: none;
  }
}

@media (min-width: 360px) and (max-width: 639px) {
  .acts {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--s-2);
  }

  .acts > * {
    padding-inline: var(--s-2);
  }
}

@media (max-width: 639px) {
  .acts > *,
  .baris-atasan > * {
    height: 2.75rem;
  }

  .page :deep(.s-sm) {
    --btn-h: 2.75rem;
  }
}

.filter {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-3);
  padding: var(--s-4) var(--s-5) var(--s-5);
}

@media (min-width: 360px) and (max-width: 639px) {
  .filter {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: var(--s-4);
  }

  .filter-search {
    grid-column: 1 / -1;
  }

  .filter .kat {
    grid-column: auto;
  }
}

/* Search and month share a row from 640px; the category row always spans. */
@media (min-width: 640px) {
  .filter {
    grid-template-columns: minmax(0, 1fr) minmax(9.5rem, 12rem);
    gap: var(--s-4);
  }
}

.kat {
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  min-width: 0;
  grid-column: 1 / -1;
}

.kat-narrow {
  display: flex;
}

.kat-wide {
  display: none;
}

@media (min-width: 1024px) {
  .kat-narrow {
    display: none;
  }

  .kat-wide {
    display: block;
  }
}

.kat-seg {
  width: 100%;
}

.kat-seg :deep(.opt) {
  height: 2.75rem;
}

.baris-atasan {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  flex-wrap: wrap;
  margin-bottom: var(--s-4);
}

.count {
  font: var(--t-body-sm);
  color: var(--ink-3);
}

.jumlah {
  color: var(--ink-2);
}

.sep {
  margin-inline: var(--s-2);
  color: var(--ink-3);
}

.sheet-fields {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
}

.sheet-teks {
  font: var(--t-body);
  color: var(--ink);
  line-height: 1.5;
}

.sheet-subteks {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
}

.sheet-warn {
  display: flex;
  flex-direction: column;
  gap: var(--s-3);
  padding: var(--s-3) var(--s-4);
  border-radius: var(--r-md);
  background: var(--surface-sunken);
  border: 1px solid var(--hairline);
}

.opt-label {
  display: flex;
  align-items: flex-start;
  gap: var(--s-2);
  font: var(--t-body-sm);
  color: var(--ink-2);
  cursor: pointer;
  line-height: 1.4;
}

.opt-label input {
  margin-top: 0.1875rem;
  flex: none;
}

.sheet-aksi {
  display: flex;
  flex: 1;
  gap: var(--s-3);
}

.sheet-aksi > * {
  flex: 1 1 auto;
}

@media (min-width: 480px) {
  .sheet-aksi {
    justify-content: flex-end;
  }

  .sheet-aksi > * {
    flex: none;
  }
}
</style>
