<script setup lang="ts">
/** Capture form for one income transaction: the fields, and what classification will do with them. */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import AppButton from "@/components/ui/AppButton.vue";
import AppCard from "@/components/ui/AppCard.vue";
import AppField from "@/components/ui/AppField.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppPill from "@/components/ui/AppPill.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import AiConsentNote from "@/components/app/AiConsentNote.vue";
import SourceTag from "@/components/app/SourceTag.vue";
import WorkpaperNote from "@/components/app/WorkpaperNote.vue";
import { ApiFailure, isAbortError, terapkanFieldErrors } from "@/lib/api";
import { KATEGORI_DASAR_HUKUM } from "@/lib/dasarHukum";
import { CAPABILITIES } from "@/lib/capabilities";
import {
  KATEGORI_LABEL,
  PUBLIC_RULESET,
  SOURCE_CHANNEL_LABEL,
  SUMBER_LABEL,
  type Kategori,
  type SourceChannel,
  type Sumber,
} from "@/lib/domain";
import { parseRupiah, rupiah } from "@/lib/format";
import { useKuotaStore } from "@/stores/kuota";
import { useSessionStore } from "@/stores/session";
import { useProfilStore } from "@/stores/profil";
import { useTransaksiStore } from "@/stores/transaksi";

const store = useTransaksiStore();
const profil = useProfilStore();
const kuota = useKuotaStore();
const session = useSessionStore();
const router = useRouter();

const tanggalTransaksi = ref(hariIni());
const klien = ref("");
const keterangan = ref("");
const nominal = ref("");
const faktur = ref("");
const dipotong = ref("");
const kanal = ref<SourceChannel>("other");
const sudahCobaSimpan = ref(false);
const galatSimpan = ref("");
/** Free-account upload block. The template links "Kuota" only for this exact text. */
const PESAN_UNGGAH_BERBAYAR =
  "Unggah struk hanya untuk akun berbayar aktif. Isi transaksi secara manual, atau lihat paket di halaman Kuota.";
/** Server 422 field map. */
const galatServer = reactive<Record<string, string>>({});
const sibuk = ref(false);
const membaca = ref(false);
const modeInput = ref<"manual" | "foto">("manual");
const tersimpanId = ref("");
const draftKey = computed(() => `kp-draft-transaksi-${session.user?.user_id ?? "anon"}`);
const masihTerpasang = ref(true);
let simpanAbort: AbortController | null = null;
onBeforeUnmount(() => {
  masihTerpasang.value = false;
  simpanAbort?.abort();
  simpanAbort = null;
});

function bersihkanGalatServer() {
  for (const key of Object.keys(galatServer)) delete galatServer[key];
}

watch(tanggalTransaksi, () => {
  delete galatServer.tx_date;
});
watch(klien, () => {
  delete galatServer.client_name;
});
watch(keterangan, () => {
  delete galatServer.description;
});
watch(nominal, () => {
  delete galatServer.amount_idr;
});
watch(faktur, () => {
  delete galatServer.invoice_no;
});
watch(dipotong, () => {
  delete galatServer.withheld_tax_amount_idr;
});
watch(kanal, () => {
  delete galatServer.source_channel;
});

const BATAS_BERKAS_BYTE = 8 * 1024 * 1024;
const berkas = ref<File | null>(null);
const imageId = ref("");

const kanalOpsi = (Object.keys(SOURCE_CHANNEL_LABEL) as SourceChannel[]).map((k) => ({
  value: k,
  label: SOURCE_CHANNEL_LABEL[k],
}));

const sumberOpsi = Object.keys(SUMBER_LABEL) as Sumber[];

/** How each of the four categories is read per regulation definition. */
const CARA_MEMBACA: Record<Kategori, string> = {
  usaha: KATEGORI_DASAR_HUKUM.usaha.teks,
  pekerjaan_bebas: KATEGORI_DASAR_HUKUM.pekerjaan_bebas.teks,
  already_final: KATEGORI_DASAR_HUKUM.already_final.teks,
  non_object: KATEGORI_DASAR_HUKUM.non_object.teks,
};

const TONE: Record<Kategori, "usaha" | "bebas" | "final" | "non"> = {
  usaha: "usaha",
  pekerjaan_bebas: "bebas",
  already_final: "final",
  non_object: "non",
};

const panduan = (Object.keys(KATEGORI_LABEL) as Kategori[]).map((k) => ({
  key: k,
  label: KATEGORI_LABEL[k],
  tone: TONE[k],
  teks: CARA_MEMBACA[k],
}));

const nominalAngka = computed(() => parseRupiah(nominal.value));
const wajibBelumLengkap = computed(() => {
  const kurang: string[] = [];
  if (!tanggalTransaksi.value) kurang.push("tanggal transaksi");
  if (!klien.value.trim()) kurang.push("nama klien atau lawan transaksi");
  if (!keterangan.value.trim()) kurang.push("deskripsi layanan atau barang");
  if (nominalAngka.value === null || nominalAngka.value <= 0) kurang.push("nominal bruto");
  return kurang;
});
const dipotongAngka = computed(() =>
  dipotong.value.trim() === "" ? 0 : parseRupiah(dipotong.value),
);

/** An empty untouched field stays quiet; anything typed is checked as it is typed. */
const galatTanggal = computed(() => {
  if (galatServer.tx_date) return galatServer.tx_date;
  return tanggalTransaksi.value || !sudahCobaSimpan.value ? "" : "Tanggal transaksi wajib diisi.";
});

const galatKlien = computed(() => {
  if (galatServer.client_name) return galatServer.client_name;
  return klien.value.trim() || !sudahCobaSimpan.value ? "" : "Nama klien wajib diisi.";
});

const galatNominal = computed(() => {
  if (galatServer.amount_idr) return galatServer.amount_idr;
  if (nominal.value === "" && !sudahCobaSimpan.value) return "";
  if (nominal.value === "") return "Nominal bruto wajib diisi.";
  if (nominalAngka.value === null) return "Nominal harus angka bulat saja, misalnya 12500000.";
  if (nominalAngka.value <= 0) return "Nominal harus lebih besar dari nol.";
  return "";
});

const galatPajak = computed(() => {
  if (galatServer.withheld_tax_amount_idr) return galatServer.withheld_tax_amount_idr;
  return dipotongAngka.value === null
    ? "Pajak dipotong harus angka bulat saja, misalnya 3750000."
    : "";
});

const galatFaktur = computed(() => galatServer.invoice_no || "");
const galatDeskripsi = computed(() => {
  if (galatServer.description) return galatServer.description;
  return keterangan.value.trim() || !sudahCobaSimpan.value
    ? ""
    : "Deskripsi layanan atau barang wajib diisi.";
});
const galatKanal = computed(() => galatServer.source_channel || "");

function hariIni(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

onMounted(async () => {
  await profil.muat();
  await kuota.muat();
  try {
    const data = JSON.parse(sessionStorage.getItem(draftKey.value) || "null");
    if (data) {
      tanggalTransaksi.value = data.tanggal || tanggalTransaksi.value;
      klien.value = data.klien || "";
      keterangan.value = data.keterangan || "";
      nominal.value = data.nominal || "";
      faktur.value = data.faktur || "";
      dipotong.value = data.dipotong || "";
      kanal.value = data.kanal || "other";
    }
  } catch {
    /* A damaged draft can be ignored. */
  }
});

watch([tanggalTransaksi, klien, keterangan, nominal, faktur, dipotong, kanal], () => {
  try {
    sessionStorage.setItem(
      draftKey.value,
      JSON.stringify({
        tanggal: tanggalTransaksi.value,
        klien: klien.value,
        keterangan: keterangan.value,
        nominal: nominal.value,
        faktur: faktur.value,
        dipotong: dipotong.value,
        kanal: kanal.value,
      }),
    );
  } catch {
    /* Entry remains usable without storage. */
  }
});

function pilihBukti() {
  if (!kuota.berbayar) {
    galatSimpan.value = PESAN_UNGGAH_BERBAYAR;
    return;
  }
  if (!session.persetujuanAi) {
    galatSimpan.value = "Aktifkan persetujuan AI di Profil sebelum membaca foto.";
    return;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/jpeg,image/png";
  input.onchange = () => {
    berkas.value = input.files?.[0] ?? null;
    // A different file invalidates whatever was uploaded before, so a later
    // save can never confirm the previous image against this form.
    imageId.value = "";
    void unggah();
  };
  input.click();
}

async function unggah() {
  if (!berkas.value) return;
  galatSimpan.value = "";
  if (!["image/jpeg", "image/png"].includes(berkas.value.type)) {
    galatSimpan.value = "Berkas harus berupa foto JPEG atau PNG.";
    return;
  }
  if (berkas.value.size > BATAS_BERKAS_BYTE) {
    galatSimpan.value = "Ukuran foto maksimal 8 MB.";
    return;
  }
  if (!kuota.berbayar) {
    galatSimpan.value = PESAN_UNGGAH_BERBAYAR;
    return;
  }
  if (!session.persetujuanAi) {
    galatSimpan.value = "Persetujuan pemrosesan AI diperlukan sebelum fitur ini digunakan.";
    return;
  }
  try {
    membaca.value = true;
    const hasil = await store.unggahStruk(berkas.value);
    imageId.value = hasil.image_id;
    const calon = hasil.candidate_fields;
    nominal.value = calon.amount_idr ? String(calon.amount_idr) : "";
    tanggalTransaksi.value = calon.tx_date || hariIni();
    klien.value = calon.client_name ?? "";
    faktur.value = calon.invoice_no ?? "";
    keterangan.value = calon.description ?? "";
  } catch (error) {
    imageId.value = "";
    if (error instanceof ApiFailure && error.code === "PAID_SUBSCRIPTION_REQUIRED") {
      galatSimpan.value = PESAN_UNGGAH_BERBAYAR;
      void kuota.muat(true);
    } else {
      galatSimpan.value = error instanceof ApiFailure ? error.message : "Unggah gagal.";
    }
  } finally {
    membaca.value = false;
  }
}

watch(
  () => session.persetujuanAi,
  (setuju) => {
    if (!setuju) imageId.value = "";
    if (setuju && berkas.value && !imageId.value) void unggah();
  },
);
watch(modeInput, (mode) => {
  if (mode === "manual") {
    imageId.value = "";
    berkas.value = null;
  }
});

function batal() {
  router.back();
}

async function simpan() {
  if (sibuk.value) return;
  sudahCobaSimpan.value = true;
  galatSimpan.value = "";
  bersihkanGalatServer();
  const nilai = nominalAngka.value;
  const pajak = dipotongAngka.value;
  if (!tanggalTransaksi.value || klien.value.trim() === "" || keterangan.value.trim() === "")
    return;
  if (nilai === null || nilai <= 0 || pajak === null) return;
  if (profil.belumAda || (profil.profile && !profil.profile.nib_status)) return;
  sibuk.value = true;
  simpanAbort?.abort();
  simpanAbort = new AbortController();
  const signal = simpanAbort.signal;
  try {
    const fields = {
      amount_idr: nilai,
      tx_date: tanggalTransaksi.value,
      client_name: klien.value.trim(),
      description: keterangan.value.trim(),
      invoice_no: faktur.value.trim() || undefined,
      withheld_tax_amount_idr: pajak,
      source_channel: kanal.value,
    };
    const row = imageId.value
      ? await store.konfirmasiStruk(
          imageId.value,
          {
            confirmed_amount_idr: nilai,
            confirmed_tx_date: tanggalTransaksi.value,
            confirmed_client_name: klien.value.trim(),
            confirmed_description: keterangan.value.trim(),
            confirmed_invoice_no: faktur.value.trim(),
            withheld_tax_amount_idr: pajak,
            source_channel: kanal.value,
          },
          { signal },
        )
      : await store.buat(fields, { signal });
    if (!masihTerpasang.value) return;
    tersimpanId.value = row.id;
    try {
      sessionStorage.removeItem(draftKey.value);
    } catch {
      /* Ignore unavailable storage. */
    }
    await router.push({ path: `/transaksi/${row.id}`, query: { tersimpan: "1" } });
  } catch (error) {
    if (!masihTerpasang.value || isAbortError(error)) return;
    if (error instanceof ApiFailure && Object.keys(error.fieldErrors).length > 0) {
      terapkanFieldErrors(error.fieldErrors, galatServer);
      galatSimpan.value = error.message || "Periksa isian yang ditandai.";
      return;
    }
    galatSimpan.value = error instanceof ApiFailure ? error.message : "Simpan gagal.";
  } finally {
    if (masihTerpasang.value) sibuk.value = false;
  }
}
</script>

<template>
  <div class="page">
    <header class="lede">
      <div>
        <h2 class="t1">Catat transaksi pendapatan</h2>
        <p class="sub">
          Isi apa yang benar-benar terjadi di lapangan. Kategori, tarif, dan batas bebas tidak
          dipilih di sini: klasifikasi berjalan otomatis setelah transaksi disimpan.
        </p>
      </div>
    </header>

    <div
      v-if="profil.belumAda || (profil.profile && !profil.profile.nib_status)"
      class="peringatan-profil"
      role="status"
    >
      <p>
        Isi status NIB di profil sebelum mencatat transaksi pertama. Draf tersimpan di perangkat
        ini.
      </p>
      <AppButton to="/profil?onboarding=1&amp;lanjut=%2Ftransaksi%2Fbaru" variant="outline"
        >Isi profil sekarang</AppButton
      >
    </div>
    <div v-if="tersimpanId" role="status">
      Transaksi tersimpan.
      <RouterLink :to="`/transaksi/${tersimpanId}`">Lihat detail transaksi</RouterLink>
    </div>
    <div v-if="CAPABILITIES.ocrUpload" class="mode-bar">
      <div class="mode-btns">
        <AppButton
          :variant="modeInput === 'manual' ? 'primary' : 'outline'"
          :aria-pressed="modeInput === 'manual'"
          size="sm"
          @click="modeInput = 'manual'"
          >Isi manual</AppButton
        >
        <AppButton
          :variant="modeInput === 'foto' ? 'primary' : 'outline'"
          :aria-pressed="modeInput === 'foto'"
          size="sm"
          @click="modeInput = 'foto'"
          >Baca dari foto</AppButton
        >
      </div>
      <p class="mode-note">Isian tetap ada saat Anda berganti cara input.</p>
    </div>
    <div v-if="modeInput === 'foto'" class="panel-foto">
      <p>
        Foto JPEG atau PNG, maksimal 8 MB. Fitur ini memerlukan paket berbayar dan persetujuan AI.
      </p>
      <AiConsentNote ringkas />
      <AppButton v-if="!kuota.berbayar" to="/kuota?alasan=ocr_berbayar" variant="outline"
        >Lihat langganan</AppButton
      >
      <AppButton v-else variant="outline" :disabled="membaca" @click="pilihBukti">{{
        membaca ? "Membaca struk…" : "Pilih foto"
      }}</AppButton>
      <div v-if="imageId" role="status">
        <p>Periksa hasil sebelum menyimpan, termasuk tanggal. Semua kolom dapat diubah.</p>
        <p v-if="wajibBelumLengkap.length">
          Masih perlu diisi atau diperbaiki: {{ wajibBelumLengkap.join(", ") }}.
        </p>
      </div>
      <p v-if="galatSimpan" role="alert">{{ galatSimpan }}</p>
    </div>

    <div class="grid">
      <AppCard
        as="form"
        novalidate
        title="Detail transaksi"
        subtitle="Kolom bertanda bintang wajib diisi."
        @submit.prevent="simpan"
      >
        <div class="fields">
          <AppField
            label="Tanggal transaksi"
            required
            for-id="tanggal"
            :error="galatTanggal"
            field="tx_date"
          >
            <AppInput
              id="tanggal"
              v-model="tanggalTransaksi"
              type="date"
              required
              :invalid="!!galatTanggal"
            />
          </AppField>

          <AppField
            label="Nama klien atau lawan transaksi"
            required
            for-id="klien"
            :error="galatKlien"
            field="client_name"
          >
            <AppInput
              id="klien"
              v-model="klien"
              required
              :invalid="!!galatKlien"
              placeholder="mis. PT Maju Bersama"
              autocomplete="off"
            />
          </AppField>

          <AppField
            label="Deskripsi layanan atau barang"
            required
            for-id="deskripsi"
            hint="Tulis yang dibaca klasifikasi: barang atau jasa apa, berapa banyak, dan untuk siapa."
            :error="galatDeskripsi"
            field="description"
          >
            <textarea
              id="deskripsi"
              v-model="keterangan"
              class="ta"
              rows="3"
              required
              :aria-invalid="galatDeskripsi ? 'true' : undefined"
              placeholder="mis. Penjualan 100 pcs merchandise custom"
            />
          </AppField>

          <div class="pair">
            <AppField
              label="Nominal bruto (omzet tercatat)"
              required
              for-id="nominal"
              hint="Bruto sebelum dipotong lawan transaksi."
              :error="galatNominal"
              field="amount_idr"
            >
              <AppInput
                id="nominal"
                v-model="nominal"
                mono
                inputmode="numeric"
                required
                :invalid="!!galatNominal"
                placeholder="12500000"
              >
                <template #pre>Rp</template>
              </AppInput>
            </AppField>

            <AppField
              label="Nomor faktur atau bukti potong"
              for-id="faktur"
              optional
              hint="Dipakai untuk menemukan nomor yang sama tercatat dua kali."
              :error="galatFaktur"
              field="invoice_no"
            >
              <AppInput
                id="faktur"
                v-model="faktur"
                :invalid="!!galatFaktur"
                placeholder="mis. INV-2026-018"
                autocomplete="off"
              />
            </AppField>
          </div>

          <AppField
            label="Pajak yang sudah dipotong lawan transaksi"
            for-id="dipotong"
            optional
            hint="Isi hanya bila potongannya benar-benar sudah diterima."
            :error="galatPajak"
            field="withheld_tax_amount_idr"
          >
            <AppInput
              id="dipotong"
              v-model="dipotong"
              mono
              inputmode="numeric"
              placeholder="0"
              :invalid="!!galatPajak"
            >
              <template #pre>Rp</template>
            </AppInput>
          </AppField>

          <AppField
            label="Saluran penjualan"
            for-id="kanal"
            :error="galatKanal"
            field="source_channel"
          >
            <AppSelect id="kanal" v-model="kanal" :options="kanalOpsi" />
          </AppField>

          <p v-if="galatSimpan === PESAN_UNGGAH_BERBAYAR" class="kunci" role="alert">
            Unggah struk hanya untuk akun berbayar aktif. Isi transaksi secara manual, atau lihat
            paket di halaman <RouterLink to="/kuota?alasan=ocr_berbayar">Kuota</RouterLink>.
          </p>
          <p v-else-if="galatSimpan" class="kunci" role="alert">{{ galatSimpan }}</p>
          <div class="aksi">
            <AppButton variant="ghost" size="lg" @click="batal">Batal</AppButton>
            <AppButton
              type="submit"
              variant="primary"
              size="lg"
              icon="checkCircle"
              :disabled="
                sibuk ||
                membaca ||
                !!tersimpanId ||
                profil.belumAda ||
                (profil.profile !== null && !profil.profile.nib_status)
              "
            >
              Simpan dan klasifikasikan
            </AppButton>
          </div>
        </div>
      </AppCard>

      <aside class="aside">
        <AppCard inset>
          <details class="ref-lipat">
            <summary class="ref-ringkas">Panduan empat kategori pajak</summary>
            <div class="ref-isi">
              <p class="ref-sub">Klasifikasi memilih satu, tidak ada kategori kelima.</p>
              <ol class="panduan">
                <li v-for="p in panduan" :key="p.key">
                  <AppPill size="sm" :label="p.label" :tone="p.tone" />
                  <p>{{ p.teks }}</p>
                </li>
              </ol>
              <p class="kunci">
                Batas bebas {{ rupiah(PUBLIC_RULESET.bebasUsaha) }} per {{ PUBLIC_RULESET.nama }}
                hanya berlaku pada omzet usaha. Pekerjaan bebas tidak memakainya, jadi sisa batas
                bukan sisa seluruh penghasilan.
              </p>
            </div>
          </details>
        </AppCard>

        <AppCard inset>
          <details class="ref-lipat">
            <summary class="ref-ringkas">Arti asal kategori</summary>
            <div class="ref-isi">
              <p class="ref-sub">Sumbernya selalu ditampilkan berdampingan dengan kategorinya.</p>
              <div class="tag-row">
                <SourceTag v-for="s in sumberOpsi" :key="s" :sumber="s" />
              </div>
              <p class="kunci">
                Kalau keterangan belum cukup untuk dipastikan, barisnya menunggu jawaban Anda dan
                ditandai perlu klarifikasi.
              </p>
            </div>
          </details>
        </AppCard>

        <WorkpaperNote />
      </aside>
    </div>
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

.t1 {
  font: var(--t-title-2);
  letter-spacing: var(--track-title-2);
}

.sub {
  font: var(--t-body);
  color: var(--ink-2);
  max-width: 34rem;
  margin-top: var(--s-2);
}

.mode-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-3);
}

.mode-btns {
  display: inline-flex;
  gap: var(--s-2);
}

.mode-note {
  font: var(--t-body-sm);
  color: var(--ink-3);
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-6);
}

@media (min-width: 1024px) {
  .grid {
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    gap: var(--s-8);
    align-items: start;
  }
}

.fields {
  display: flex;
  flex-direction: column;
  gap: var(--s-5);
}

.pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-5);
}

@media (min-width: 640px) {
  .pair {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* Same shell as AppInput, so a textarea does not read as a different control. */
.ta {
  width: 100%;
  min-height: 2.75rem;
  padding: 0.6875rem var(--s-3);
  background: var(--surface);
  border: 1px solid var(--hairline-strong);
  border-radius: var(--r-md);
  font: var(--t-body);
  letter-spacing: var(--track-body);
  resize: vertical;
  transition:
    border-color var(--t-fast) var(--ease-out-soft),
    box-shadow var(--t-fast) var(--ease-out-soft);
}

.ta::placeholder {
  color: var(--ink-3);
}

.ta:focus {
  border-color: var(--focus);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--focus) 20%, transparent);
}

/* A phone must not zoom the page when the field is focused. */
@media (max-width: 767px) {
  .ta {
    font-size: 1rem;
    line-height: 1.45;
  }
}

.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--s-1);
  padding: var(--s-6) var(--s-5);
  text-align: center;
  background: var(--surface-sunken);
  border: 1px dashed var(--hairline-strong);
  border-radius: var(--r-lg);
  color: var(--ink-3);
  cursor: pointer;
  transition:
    background-color var(--t-fast) var(--ease-out-soft),
    border-color var(--t-fast) var(--ease-out-soft);
}

.drop:hover {
  background: var(--surface-raised);
  border-color: var(--accent-line);
}

.drop-ic {
  color: var(--ink-3);
}

.drop-title {
  font: var(--t-label);
  font-weight: 600;
  letter-spacing: var(--track-label);
  color: var(--ink);
}

.drop-sub {
  font: var(--t-body-sm);
  color: var(--ink-2);
}

.drop-note {
  font: var(--t-caption);
  letter-spacing: var(--track-caption);
  color: var(--ink-3);
  max-width: 26rem;
  margin-top: var(--s-2);
}

/* The submit row is the last thing in the form, in normal flow. It does not
   float or stick: the page scrolls past it like any other content. */
.aksi {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-3);
  margin-top: var(--s-2);
  padding-top: var(--s-5);
  border-top: 1px solid var(--hairline);
}

.aksi > * {
  flex: 1 1 auto;
}

@media (min-width: 640px) {
  .aksi {
    justify-content: flex-end;
  }

  .aksi > * {
    flex: none;
  }
}

@media (max-width: 639px) {
  .page :deep(.s-sm) {
    --btn-h: 2.75rem;
  }
}

.aside {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
}

.ref-lipat {
  display: flex;
  flex-direction: column;
}

.ref-ringkas {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  font: var(--t-label);
  font-weight: 600;
  color: var(--ink);
  list-style: none;
}

.ref-ringkas::-webkit-details-marker {
  display: none;
}

.ref-ringkas::before {
  content: "";
  width: 0.4375rem;
  height: 0.4375rem;
  border-right: 1.75px solid var(--ink-2);
  border-bottom: 1.75px solid var(--ink-2);
  transform: rotate(-45deg);
  transition: transform var(--t-fast) var(--ease-out-soft);
}

.ref-lipat[open] > .ref-ringkas::before {
  transform: rotate(45deg);
}

.ref-ringkas:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
  border-radius: var(--r-xs);
}

.ref-isi {
  display: flex;
  flex-direction: column;
  gap: var(--s-3);
  margin-top: var(--s-3);
  padding-top: var(--s-3);
  border-top: 1px solid var(--hairline);
}

.ref-sub {
  font: var(--t-body-sm);
  color: var(--ink-2);
}

.panel-foto {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s-3);
  padding: var(--s-4);
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--hairline-strong);
  color: var(--ink-2);
  font: var(--t-body-sm);
}

.panduan {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
}

.panduan li {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s-2);
}

.panduan p {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
}

.kunci {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
  margin-top: var(--s-4);
  padding-top: var(--s-4);
  border-top: 1px solid var(--hairline);
}

.peringatan-profil {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--s-3);
  margin-top: var(--s-4);
  padding: var(--s-4);
  border-radius: var(--r-md);
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  color: var(--warn-ink);
}

.peringatan-isi {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s-3);
  font: var(--t-body-sm);
  line-height: 1.45;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}
</style>
