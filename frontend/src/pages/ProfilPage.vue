<script setup lang="ts">
/** Year profile, devices, and account deletion. Entity type is orang pribadi only. */
import { computed, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppButton from "@/components/ui/AppButton.vue";
import AppCard from "@/components/ui/AppCard.vue";
import AppField from "@/components/ui/AppField.vue";
import AppIcon from "@/components/ui/AppIcon.vue";
import AppInput from "@/components/ui/AppInput.vue";
import AppPill from "@/components/ui/AppPill.vue";
import AppSegmented from "@/components/ui/AppSegmented.vue";
import AppSelect from "@/components/ui/AppSelect.vue";
import AppSheet from "@/components/ui/AppSheet.vue";
import AiConsentNote from "@/components/app/AiConsentNote.vue";
import PanduanPanel from "@/components/app/PanduanPanel.vue";
import WorkpaperNote from "@/components/app/WorkpaperNote.vue";
import { ApiFailure } from "@/lib/api";
import { CAPABILITIES } from "@/lib/capabilities";
import { HAPUS_AKUN } from "@/lib/domain";
import { parseRupiah, rupiah, tanggalWaktuJakarta } from "@/lib/format";
import { useKuotaStore } from "@/stores/kuota";
import { useProfilStore } from "@/stores/profil";
import { usePanduanStore } from "@/stores/panduan";
import { useSessionStore } from "@/stores/session";
import type { ProfileUpdate } from "@/lib/wire";
import { safeDestination } from "@/lib/flow";

const session = useSessionStore();
const profil = useProfilStore();
const panduan = usePanduanStore();
const kuota = useKuotaStore();
const router = useRouter();
const route = useRoute();
const onboarding = computed(() => route.query.onboarding === "1");

const inisial = computed(
  () => (profil.profile?.name || session.tampilanNama).trim().charAt(0).toUpperCase() || "?",
);
const labelTier = computed(() => kuota.labelTier || "Status belum tersedia");

const temaOpsi = [
  { value: "light", label: "Terang" },
  { value: "dark", label: "Gelap" },
];

const sedangUbah = ref(false);
const galat = ref("");
const draft = reactive({
  name: "",
  nib_status: "unknown",
  nib_last_4: "",
  kbli_code: "",
  business_description: "",
  spouse_tax_status: "unknown" as ProfileUpdate["spouse_tax_status"],
  has_selected_article_17: "",
  has_sole_proprietor_company: "",
  receives_salary: "",
  is_new_taxpayer_current_year: "",
  spouse_current_usaha_idr: "0",
  spouse_current_pekerjaan_bebas_idr: "0",
  spouse_current_already_final_idr: "0",
  prior_user_usaha_idr: "",
  prior_user_pekerjaan_bebas_idr: "",
  prior_user_already_final_idr: "",
  prior_spouse_usaha_idr: "",
  prior_spouse_pekerjaan_bebas_idr: "",
  prior_spouse_already_final_idr: "",
});

const nibOpsi = [
  { value: "unknown", label: "Belum diketahui" },
  { value: "no_nib", label: "Tidak punya NIB" },
  { value: "has_nib", label: "Punya NIB" },
];
const spouseTaxOptions = [
  { value: "unknown", label: "Belum tahu" },
  { value: "unmarried", label: "Tidak kawin" },
  { value: "separate", label: "Terpisah (PH/MT)" },
  { value: "joint", label: "Digabung" },
];
const jawabanOpsi = [
  { value: "", label: "Belum tahu" },
  { value: "yes", label: "Ya" },
  { value: "no", label: "Tidak" },
];

const FIELD_LABELS: Record<string, string> = {
  name: "Nama",
  nib_status: "Status NIB",
  nib_last_4: "Empat digit NIB",
  kbli_code: "KBLI",
  business_description: "Uraian usaha",
  marital_status: "Status perkawinan",
  spouse_tax_status: "Status perpajakan pasangan",
  spouse_aggregation_active: "Agregasi Pasal 58",
  has_selected_article_17: "Memilih tarif umum Pasal 17",
  has_sole_proprietor_company: "Memiliki Perseroan Perorangan",
  receives_salary: "Menerima gaji sebagai pegawai",
  is_new_taxpayer_current_year: "Wajib pajak baru",
  spouse_current_usaha_idr: "Omzet usaha pasangan tahun ini",
  spouse_current_pekerjaan_bebas_idr: "Pekerjaan bebas pasangan tahun ini",
  spouse_current_already_final_idr: "Final tersendiri pasangan tahun ini",
  prior_user_usaha_idr: "Usaha Anda tahun lalu",
  prior_user_pekerjaan_bebas_idr: "Pekerjaan bebas Anda tahun lalu",
  prior_user_already_final_idr: "Final tersendiri Anda tahun lalu",
  prior_spouse_usaha_idr: "Usaha pasangan tahun lalu",
  prior_spouse_pekerjaan_bebas_idr: "Pekerjaan bebas pasangan tahun lalu",
  prior_spouse_already_final_idr: "Final tersendiri pasangan tahun lalu",
};

function labelNib(status?: string, masked?: string | null): string {
  if (masked) return `Punya NIB · ${masked}`;
  if (status === "no_nib") return "Tidak punya NIB";
  if (status === "has_nib") return "Punya NIB";
  return "Belum diketahui";
}

function formatNilaiJejak(field: string, val?: string | null): string {
  if (field === "is_new_taxpayer_current_year") {
    if (val === "True" || val === "true") return "Ya";
    if (val === "False" || val === "false") return "Tidak";
    return "Belum tahu";
  }
  if (!val || val === "kosong") return "kosong";
  if (field === "nib_status") {
    if (val === "no_nib") return "Tidak punya NIB";
    if (val === "has_nib") return "Punya NIB";
    if (val === "unknown") return "Belum diketahui";
  }
  if (field === "marital_status") {
    if (val === "yes") return "Kawin";
    if (val === "no") return "Tidak kawin";
    if (val === "unknown") return "Belum diketahui";
  }
  if (field === "spouse_tax_status") {
    const label = spouseTaxOptions.find((option) => option.value === val)?.label;
    if (label) return label;
  }
  if (
    field === "spouse_aggregation_active" ||
    field === "is_new_taxpayer_current_year" ||
    field === "has_selected_article_17" ||
    field === "has_sole_proprietor_company" ||
    field === "receives_salary"
  ) {
    if (val === "True" || val === "true") return "Ya";
    if (val === "False" || val === "false") return "Tidak";
  }
  if (field.endsWith("_idr") && /^[0-9]+$/.test(val)) {
    return rupiah(Number(val));
  }
  return val;
}

function labelOmzetTahunLalu(p: NonNullable<typeof profil.profile>): string {
  const userPrior = [
    p.prior_user_usaha_idr,
    p.prior_user_pekerjaan_bebas_idr,
    p.prior_user_already_final_idr,
  ];
  const spousePrior = p.spouse_aggregation_active
    ? [
        p.prior_spouse_usaha_idr,
        p.prior_spouse_pekerjaan_bebas_idr,
        p.prior_spouse_already_final_idr,
      ]
    : [];
  const all = [...userPrior, ...spousePrior];
  if (all.some((v) => v !== null && v !== undefined)) {
    const total = all.reduce<number>((sum, v) => sum + (v ?? 0), 0);
    return rupiah(total);
  }
  if (p.is_new_taxpayer_current_year) return "Wajib pajak baru tahun ini";
  return "Belum diisi";
}

const baris = computed(() => {
  const p = profil.profile;
  if (!p) return [];
  return [
    { key: "name", label: "Nama", nilai: p.name || "Belum diisi" },
    { key: "entity", label: "Jenis wajib pajak", nilai: "Orang pribadi" },
    { key: "nib", label: "Status NIB", nilai: labelNib(p.nib_status, p.nib_masked) },
    { key: "kbli", label: "KBLI", nilai: p.kbli_code || "Belum diisi" },
    { key: "usaha", label: "Uraian usaha", nilai: p.business_description || "Belum diisi" },
    {
      key: "kawin",
      label: "Status perpajakan pasangan",
      nilai:
        spouseTaxOptions.find((option) => option.value === p.spouse_tax_status)?.label ??
        "Belum tahu",
    },
    {
      key: "pasal",
      label: "Agregasi Pasal 58",
      nilai: p.spouse_aggregation_active ? "Ya" : "Tidak",
    },
    {
      key: "prior_gross",
      label: "Omzet tahun lalu",
      nilai: labelOmzetTahunLalu(p),
    },
  ];
});

function uang(nilai: number) {
  return String(nilai);
}

/**
 * A stored profile that says "aggregation on" but "spouse status unknown" is
 * inconsistent. Saving it untouched would silently switch aggregation off, so
 * the user must choose a status explicitly. We do not guess which one.
 */
const perluPilihPasangan = ref(false);
const simpanDikunci = computed(
  () => perluPilihPasangan.value && draft.spouse_tax_status === "unknown",
);

function mulaiUbah() {
  const p = profil.profile;
  perluPilihPasangan.value =
    p?.spouse_tax_status === "unknown" && p?.spouse_aggregation_active === true;
  draft.name = p?.name ?? "";
  draft.nib_status = p?.nib_status || "unknown";
  draft.nib_last_4 =
    p?.nib_status === "has_nib" ? (p.nib_masked?.match(/(\d{4})$/)?.[1] ?? "") : "";
  draft.kbli_code = p?.kbli_code ?? "";
  draft.business_description = p?.business_description ?? "";
  draft.spouse_tax_status = p?.spouse_tax_status || "unknown";
  draft.has_selected_article_17 =
    p?.has_selected_article_17 == null ? "" : p.has_selected_article_17 ? "yes" : "no";
  draft.has_sole_proprietor_company =
    p?.has_sole_proprietor_company == null ? "" : p.has_sole_proprietor_company ? "yes" : "no";
  draft.receives_salary = p?.receives_salary == null ? "" : p.receives_salary ? "yes" : "no";
  draft.is_new_taxpayer_current_year =
    p?.is_new_taxpayer_current_year == null ? "" : p.is_new_taxpayer_current_year ? "yes" : "no";
  draft.spouse_current_usaha_idr = uang(p?.spouse_current_usaha_idr ?? 0);
  draft.spouse_current_pekerjaan_bebas_idr = uang(p?.spouse_current_pekerjaan_bebas_idr ?? 0);
  draft.spouse_current_already_final_idr = uang(p?.spouse_current_already_final_idr ?? 0);
  draft.prior_user_usaha_idr = p?.prior_user_usaha_idr == null ? "" : uang(p.prior_user_usaha_idr);
  draft.prior_user_pekerjaan_bebas_idr =
    p?.prior_user_pekerjaan_bebas_idr == null ? "" : uang(p.prior_user_pekerjaan_bebas_idr);
  draft.prior_user_already_final_idr =
    p?.prior_user_already_final_idr == null ? "" : uang(p.prior_user_already_final_idr);
  draft.prior_spouse_usaha_idr =
    p?.prior_spouse_usaha_idr == null ? "" : uang(p.prior_spouse_usaha_idr);
  draft.prior_spouse_pekerjaan_bebas_idr =
    p?.prior_spouse_pekerjaan_bebas_idr == null ? "" : uang(p.prior_spouse_pekerjaan_bebas_idr);
  draft.prior_spouse_already_final_idr =
    p?.prior_spouse_already_final_idr == null ? "" : uang(p.prior_spouse_already_final_idr);
  sedangUbah.value = true;
}

function parseAngka<T extends number | null>(
  raw: string,
  label: string,
  kosong: T,
): { ok: true; value: number | T } | { ok: false; value: string } {
  const teks = raw.trim();
  if (teks === "") return { ok: true, value: kosong };
  const angka = parseRupiah(teks);
  if (angka === null) {
    return { ok: false, value: `Format ${label} tidak valid: gunakan angka rupiah.` };
  }
  return { ok: true, value: angka };
}

function booleanJawaban(raw: string): boolean | null {
  if (raw === "yes") return true;
  if (raw === "no") return false;
  return null;
}

async function simpanData() {
  galat.value = "";
  if (draft.nib_status === "has_nib" && !/^\d{4}$/.test(draft.nib_last_4.trim())) {
    galat.value = "Empat digit terakhir NIB harus berupa tepat 4 digit angka.";
    return;
  }
  const spouseUsaha = parseAngka(draft.spouse_current_usaha_idr, "omzet usaha pasangan", 0);
  if (!spouseUsaha.ok) {
    galat.value = spouseUsaha.value;
    return;
  }
  const spousePekerjaanBebas = parseAngka(
    draft.spouse_current_pekerjaan_bebas_idr,
    "pekerjaan bebas pasangan",
    0,
  );
  if (!spousePekerjaanBebas.ok) {
    galat.value = spousePekerjaanBebas.value;
    return;
  }
  const spouseFinal = parseAngka(
    draft.spouse_current_already_final_idr,
    "penghasilan final pasangan",
    0,
  );
  if (!spouseFinal.ok) {
    galat.value = spouseFinal.value;
    return;
  }
  const priorUserUsaha = parseAngka(draft.prior_user_usaha_idr, "omzet usaha tahun lalu", null);
  if (!priorUserUsaha.ok) {
    galat.value = priorUserUsaha.value;
    return;
  }
  const priorUserPekerjaanBebas = parseAngka(
    draft.prior_user_pekerjaan_bebas_idr,
    "pekerjaan bebas tahun lalu",
    null,
  );
  if (!priorUserPekerjaanBebas.ok) {
    galat.value = priorUserPekerjaanBebas.value;
    return;
  }
  const priorUserFinal = parseAngka(
    draft.prior_user_already_final_idr,
    "penghasilan final tahun lalu",
    null,
  );
  if (!priorUserFinal.ok) {
    galat.value = priorUserFinal.value;
    return;
  }
  const priorSpouseUsaha = parseAngka(
    draft.prior_spouse_usaha_idr,
    "omzet usaha pasangan tahun lalu",
    null,
  );
  if (!priorSpouseUsaha.ok) {
    galat.value = priorSpouseUsaha.value;
    return;
  }
  const priorSpousePekerjaanBebas = parseAngka(
    draft.prior_spouse_pekerjaan_bebas_idr,
    "pekerjaan bebas pasangan tahun lalu",
    null,
  );
  if (!priorSpousePekerjaanBebas.ok) {
    galat.value = priorSpousePekerjaanBebas.value;
    return;
  }
  const priorSpouseFinal = parseAngka(
    draft.prior_spouse_already_final_idr,
    "penghasilan final pasangan tahun lalu",
    null,
  );
  if (!priorSpouseFinal.ok) {
    galat.value = priorSpouseFinal.value;
    return;
  }

  const body: ProfileUpdate = {
    version: profil.profile?.version ?? 1,
    name: draft.name.trim(),
    entity_type: "orang_pribadi",
    nib_status: draft.nib_status,
    nib_last_4: draft.nib_status === "has_nib" ? draft.nib_last_4.trim() : null,
    kbli_code: draft.kbli_code.trim(),
    business_description: draft.business_description.trim(),
    marital_status: profil.profile?.marital_status ?? "unknown",
    spouse_tax_status: draft.spouse_tax_status,
    spouse_aggregation_active: draft.spouse_tax_status === "separate",
    has_selected_article_17: booleanJawaban(draft.has_selected_article_17),
    has_sole_proprietor_company: booleanJawaban(draft.has_sole_proprietor_company),
    receives_salary: booleanJawaban(draft.receives_salary),
    is_new_taxpayer_current_year: booleanJawaban(draft.is_new_taxpayer_current_year),
    spouse_current_usaha_idr: spouseUsaha.value,
    spouse_current_pekerjaan_bebas_idr: spousePekerjaanBebas.value,
    spouse_current_already_final_idr: spouseFinal.value,
    prior_user_usaha_idr: priorUserUsaha.value,
    prior_user_pekerjaan_bebas_idr: priorUserPekerjaanBebas.value,
    prior_user_already_final_idr: priorUserFinal.value,
    prior_spouse_usaha_idr: priorSpouseUsaha.value,
    prior_spouse_pekerjaan_bebas_idr: priorSpousePekerjaanBebas.value,
    prior_spouse_already_final_idr: priorSpouseFinal.value,
  };
  try {
    await profil.simpan(body);
    if (session.user) await panduan.muat();
    sedangUbah.value = false;
    if (onboarding.value) await router.push(safeDestination(route.query.lanjut));
  } catch (error) {
    galat.value = error instanceof ApiFailure ? error.message : "Simpan gagal.";
  }
}

function batalUbah() {
  sedangUbah.value = false;
}

function gantiTema(nilai: string) {
  session.setTheme(nilai === "dark" ? "dark" : "light");
}

const catatanKeamanan = ref("");
const sheetBuka = ref(false);
const konfirmasi = ref("");
const sudahDiconfirmasi = ref(false);
const bisaHapus = computed(() => konfirmasi.value === HAPUS_AKUN);
/** Shown inside the sheet the moment the typed phrase stops matching. */
const konfirmasiGagal = computed(() =>
  konfirmasi.value.length > 0 && !bisaHapus.value
    ? `Ketikan persis ${HAPUS_AKUN}, huruf kapital semua.`
    : "",
);

onMounted(() => {
  void profil.muat().then(() => {
    if (onboarding.value && (profil.belumAda || (profil.profile && !profil.profile.nib_status))) {
      mulaiUbah();
    }
    if (session.user && profil.profile) void panduan.muat();
    else panduan.bersihkan();
  });
  void kuota.muat();
  // The device list reads /auth/sessions, so it is only fetched while the block
  // that renders it exists.
  if (!onboarding.value && CAPABILITIES.activeSessions) void profil.muatSesi();
});

function bukaSheet() {
  konfirmasi.value = "";
  sudahDiconfirmasi.value = false;
  sheetBuka.value = true;
}

function tutupSheet() {
  sheetBuka.value = false;
}

async function jalankanHapus() {
  galat.value = "";
  try {
    await profil.hapusAkun();
    await session.keluar();
    sudahDiconfirmasi.value = true;
    await router.push("/");
  } catch (error) {
    galat.value = error instanceof ApiFailure ? error.message : "Hapus akun gagal.";
  }
}
</script>

<template>
  <div class="page">
    <div v-if="onboarding" class="onboarding-intro" role="status">
      <h2>Siapkan profil tahun pajak</h2>
      <p>
        Isi status NIB untuk mulai mencatat transaksi. Anda dapat melengkapi jawaban lain nanti.
      </p>
    </div>
    <header v-if="!onboarding" class="lede">
      <span class="avatar" aria-hidden="true">{{ inisial }}</span>
      <div class="ident">
        <h2 class="t1">{{ profil.profile?.name || session.tampilanNama }}</h2>
        <p class="sub">{{ session.user?.email }}</p>
      </div>
      <AppPill class="tier" tone="accent" size="sm" :label="labelTier" icon="pembisahan" />
    </header>

    <AppCard
      title="Profil tahun pajak"
      subtitle="Orang pribadi saja. NIB disimpan empat digit terakhir, ditampilkan tertutup."
    >
      <template #actions>
        <AppButton
          v-if="!sedangUbah && (!onboarding || profil.profile?.nib_status)"
          variant="ghost"
          size="sm"
          icon="ubah"
          @click="mulaiUbah"
        >
          {{ profil.profile ? "Ubah" : "Buat profil" }}
        </AppButton>
      </template>

      <p v-if="profil.belumAda && !sedangUbah" class="demo-cat">
        Profil tahun ini belum dibuat. Isi status NIB sebelum mencatat transaksi.
      </p>
      <p v-if="galat || profil.pesan" class="demo-cat" role="alert">{{ galat || profil.pesan }}</p>

      <template v-if="!sedangUbah && baris.length">
        <dl class="baca">
          <div v-for="b in baris" :key="b.key" class="baca-row">
            <dt class="u-label">{{ b.label }}</dt>
            <dd class="nilai figure">{{ b.nilai }}</dd>
          </div>
        </dl>
        <details v-if="profil.profile?.audit_trail.length" class="riwayat">
          <summary class="riwayat-ringkas">
            Riwayat perubahan ({{ profil.profile.audit_trail.length }})
          </summary>
          <ul class="baca riwayat-daftar">
            <li v-for="(jejak, i) in profil.profile.audit_trail" :key="i" class="baca-row">
              <span class="u-label">{{ FIELD_LABELS[jejak.field] || jejak.field }}</span>
              <span class="riwayat-nilai">
                {{ formatNilaiJejak(jejak.field, jejak.old_value) }} →
                {{ formatNilaiJejak(jejak.field, jejak.new_value) }}
              </span>
            </li>
          </ul>
        </details>
      </template>

      <div v-if="sedangUbah" class="form">
        <section class="sek" aria-labelledby="sek-identitas">
          <header class="sek-head">
            <h3 id="sek-identitas" class="sek-judul">Identitas usaha</h3>
            <p class="sek-sub">Nama dan data usaha yang tampil di kertas kerja.</p>
          </header>
          <div class="grid">
            <AppField label="Nama" for-id="p-nama" class="lebar">
              <AppInput id="p-nama" v-model="draft.name" />
            </AppField>
            <AppField label="Status NIB" for-id="p-nib">
              <AppSelect id="p-nib" v-model="draft.nib_status" :options="nibOpsi" />
            </AppField>
            <AppField
              v-if="draft.nib_status === 'has_nib'"
              label="Empat digit terakhir NIB"
              for-id="p-nib4"
              hint="Hanya empat digit. NIB utuh tidak disimpan."
            >
              <AppInput
                id="p-nib4"
                v-model="draft.nib_last_4"
                mono
                maxlength="4"
                inputmode="numeric"
              />
            </AppField>
          </div>
        </section>

        <div class="aksi">
          <AppButton v-if="!onboarding" variant="ghost" @click="batalUbah">Batal</AppButton>
          <AppButton variant="primary" icon="check" :disabled="simpanDikunci" @click="simpanData">
            {{ onboarding ? "Simpan dan lanjut" : "Simpan" }}
          </AppButton>
        </div>

        <details class="rincian" :open="perluPilihPasangan || undefined">
          <summary>Lengkapi rincian profil (opsional)</summary>
          <div class="rincian-isi">
            <section class="sek" aria-labelledby="sek-usaha">
              <header class="sek-head">
                <h3 id="sek-usaha" class="sek-judul">Rincian usaha</h3>
              </header>
              <div class="grid">
                <AppField label="KBLI" for-id="p-kbli">
                  <AppInput id="p-kbli" v-model="draft.kbli_code" />
                </AppField>
                <AppField label="Uraian usaha" for-id="p-usaha" class="lebar">
                  <AppInput id="p-usaha" v-model="draft.business_description" />
                </AppField>
              </div>
            </section>

            <section class="sek" aria-labelledby="sek-pasangan">
              <header class="sek-head">
                <h3 id="sek-pasangan" class="sek-judul">Pasangan dan agregasi</h3>
                <p class="sek-sub">Hanya PH/MT yang mengaktifkan agregasi Pasal 58.</p>
              </header>
              <div class="grid">
                <AppField
                  label="Status perpajakan pasangan"
                  for-id="p-status-pasangan"
                  hint="Pilih belum tahu jika belum yakin. Hanya PH/MT yang mengaktifkan agregasi Pasal 58."
                  class="lebar"
                >
                  <AppSelect
                    id="p-status-pasangan"
                    v-model="draft.spouse_tax_status"
                    :options="spouseTaxOptions"
                  />
                  <p v-if="simpanDikunci" class="peringatan-pasangan" role="alert">
                    Agregasi Pasal 58 tercatat aktif, tetapi status perpajakan pasangan belum
                    diketahui. Pilih statusnya dulu sebelum menyimpan.
                  </p>
                </AppField>
              </div>
            </section>

            <section class="sek" aria-labelledby="sek-status">
              <header class="sek-head">
                <h3 id="sek-status" class="sek-judul">Status pajak tahun ini</h3>
                <p class="sek-sub">Jawab sesuai keadaan Anda. Belum tahu boleh dibiarkan kosong.</p>
              </header>
              <div class="grid">
                <AppField label="Memilih tarif umum Pasal 17?" for-id="p-pasal17">
                  <AppSelect
                    id="p-pasal17"
                    v-model="draft.has_selected_article_17"
                    :options="jawabanOpsi"
                  />
                </AppField>
                <AppField label="Memiliki Perseroan Perorangan?" for-id="p-ptperorangan">
                  <AppSelect
                    id="p-ptperorangan"
                    v-model="draft.has_sole_proprietor_company"
                    :options="jawabanOpsi"
                  />
                </AppField>
                <AppField label="Menerima gaji sebagai pegawai?" for-id="p-gaji">
                  <AppSelect id="p-gaji" v-model="draft.receives_salary" :options="jawabanOpsi" />
                </AppField>
                <AppField label="Wajib pajak baru tahun ini?" for-id="p-wpbaru">
                  <AppSelect
                    id="p-wpbaru"
                    v-model="draft.is_new_taxpayer_current_year"
                    :options="jawabanOpsi"
                  />
                </AppField>
              </div>
            </section>

            <section
              v-show="draft.spouse_tax_status === 'separate' || draft.spouse_tax_status === 'joint'"
              class="sek"
              aria-labelledby="sek-kini"
            >
              <header class="sek-head">
                <h3 id="sek-kini" class="sek-judul">Omzet dan penghasilan pasangan tahun ini</h3>
                <p class="sek-sub">
                  Angka rupiah bulat. Isi 0 jika tidak ada; kolom kosong juga disimpan sebagai 0.
                </p>
              </header>
              <div class="grid">
                <AppField label="Omzet usaha pasangan tahun ini" for-id="p-su">
                  <AppInput
                    id="p-su"
                    v-model="draft.spouse_current_usaha_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField label="Pekerjaan bebas pasangan tahun ini" for-id="p-sp">
                  <AppInput
                    id="p-sp"
                    v-model="draft.spouse_current_pekerjaan_bebas_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField label="Final tersendiri pasangan tahun ini" for-id="p-sf">
                  <AppInput
                    id="p-sf"
                    v-model="draft.spouse_current_already_final_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
              </div>
            </section>

            <section class="sek" aria-labelledby="sek-lalu">
              <header class="sek-head">
                <h3 id="sek-lalu" class="sek-judul">Penghasilan tahun lalu</h3>
                <p class="sek-sub">Isi 0 jika tidak ada; kosongkan jika belum diketahui.</p>
              </header>
              <div class="grid">
                <AppField label="Usaha Anda tahun lalu" for-id="p-pu">
                  <AppInput
                    id="p-pu"
                    v-model="draft.prior_user_usaha_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField label="Pekerjaan bebas Anda tahun lalu" for-id="p-pp">
                  <AppInput
                    id="p-pp"
                    v-model="draft.prior_user_pekerjaan_bebas_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField label="Final tersendiri Anda tahun lalu" for-id="p-pf">
                  <AppInput
                    id="p-pf"
                    v-model="draft.prior_user_already_final_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField
                  v-show="
                    draft.spouse_tax_status === 'separate' || draft.spouse_tax_status === 'joint'
                  "
                  label="Usaha pasangan tahun lalu"
                  for-id="p-psu"
                >
                  <AppInput
                    id="p-psu"
                    v-model="draft.prior_spouse_usaha_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField
                  v-show="
                    draft.spouse_tax_status === 'separate' || draft.spouse_tax_status === 'joint'
                  "
                  label="Pekerjaan bebas pasangan tahun lalu"
                  for-id="p-psp"
                >
                  <AppInput
                    id="p-psp"
                    v-model="draft.prior_spouse_pekerjaan_bebas_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
                <AppField
                  v-show="
                    draft.spouse_tax_status === 'separate' || draft.spouse_tax_status === 'joint'
                  "
                  label="Final tersendiri pasangan tahun lalu"
                  for-id="p-psf"
                >
                  <AppInput
                    id="p-psf"
                    v-model="draft.prior_spouse_already_final_idr"
                    mono
                    inputmode="numeric"
                    placeholder="0"
                  >
                    <template #pre>Rp</template>
                  </AppInput>
                </AppField>
              </div>
            </section>

            <div class="aksi aksi-bawah">
              <AppButton v-if="!onboarding" variant="ghost" @click="batalUbah">Batal</AppButton>
              <AppButton
                variant="primary"
                icon="check"
                :disabled="simpanDikunci"
                @click="simpanData"
              >
                {{ onboarding ? "Simpan dan lanjut" : "Simpan perubahan" }}
              </AppButton>
            </div>
          </div>
        </details>
      </div>
    </AppCard>

    <template v-if="!onboarding">
      <AppCard
        id="privasi-ai"
        title="Privasi dan AI"
        subtitle="Persetujuan berlaku untuk klasifikasi, baca struk, dan asisten."
      >
        <AiConsentNote />
      </AppCard>

      <PanduanPanel v-if="profil.profile" />

      <AppCard title="Preferensi" subtitle="Berlaku untuk akun ini di perangkat ini.">
        <div class="tema">
          <span class="tema-ic">
            <AppIcon
              :name="session.theme === 'dark' ? 'bulan' : 'matahari'"
              :size="18"
              :stroke-width="1.7"
            />
          </span>
          <div class="tema-teks">
            <p class="baris-judul">{{ session.theme === "dark" ? "Mode gelap" : "Mode terang" }}</p>
            <p class="baris-sub">Pilihan yang sama ada di halaman Kuota dan langganan.</p>
          </div>
          <AppSegmented
            class="tema-seg"
            :model-value="session.theme"
            :options="temaOpsi"
            aria-label="Tampilan aplikasi"
            @update:model-value="gantiTema"
          />
        </div>
      </AppCard>

      <!-- Both rows need a route that is not there yet, so the card only renders
         while at least one of them is on; an empty security card says nothing. -->
      <AppCard
        v-if="CAPABILITIES.passwordReset || CAPABILITIES.activeSessions"
        title="Keamanan"
        subtitle="Sesi perangkat ini. Keluar hanya membatalkan sesi yang sedang dipakai."
      >
        <div class="baris-grup">
          <div v-if="CAPABILITIES.passwordReset" class="baris-tunggal">
            <div class="baris-teks">
              <p class="baris-judul">Kata sandi</p>
              <p class="baris-sub">Atur ulang lewat surel. Token tidak disimpan di peramban.</p>
            </div>
            <AppButton to="/atur-ulang" variant="outline" size="sm" icon="kunci">
              Atur ulang kata sandi
            </AppButton>
          </div>

          <div v-if="CAPABILITIES.activeSessions" class="baris-tunggal">
            <div class="baris-teks">
              <p class="baris-judul">Perangkat aktif</p>
              <p class="baris-sub">
                {{ profil.sesiPesan || "Perangkat yang masih punya sesi aktif." }}
              </p>
            </div>
            <AppButton
              variant="outline"
              size="sm"
              icon="shield"
              @click="catatanKeamanan = 'perangkat'"
            >
              Kelola perangkat
            </AppButton>
          </div>
        </div>

        <div v-if="CAPABILITIES.activeSessions && catatanKeamanan === 'perangkat'" class="kunci">
          <div v-for="s in profil.sesi" :key="s.id" class="kunci-row">
            <span>
              {{ s.device_label }}
              <span class="kunci-sub">{{ tanggalWaktuJakarta(s.last_seen_at) }}</span>
            </span>
            <AppPill v-if="s.current" size="sm" label="Perangkat ini" tone="usaha" />
            <AppButton v-else variant="ghost" size="sm" @click="profil.cabut(s.id)"
              >Cabut</AppButton
            >
          </div>
          <AppButton variant="outline" size="sm" @click="profil.cabutLain()">
            Keluar dari semua perangkat lain
          </AppButton>
        </div>
      </AppCard>

      <AppCard
        title="Zona berbahaya"
        subtitle="Menghapus profil, transaksi, citra, dan cuplikan. Pesanan pembayaran tetap tanpa identitas."
        class="bahaya"
      >
        <div class="bahaya-row">
          <div class="baris-teks">
            <p class="baris-judul">Hapus akun dan semua data</p>
            <p class="baris-sub">
              Ketik teks konfirmasi persis seperti yang diminta. Tindakan ini permanen.
            </p>
          </div>
          <AppButton variant="danger" icon="sampah" @click="bukaSheet"> Hapus akun </AppButton>
        </div>
      </AppCard>

      <WorkpaperNote />

      <AppSheet
        v-model:open="sheetBuka"
        title="Hapus akun dan semua data?"
        :subtitle="`Ketik ${HAPUS_AKUN} untuk membuka tombol penghapusan.`"
        :error="konfirmasiGagal ? konfirmasiGagal : galat"
        @close="tutupSheet"
      >
        <p v-if="!sudahDiconfirmasi" class="sheet-teks">
          Semua transaksi yang tercatat, seluruh kertas kerja, dan jawaban klarifikasi Anda akan
          hilang permanen. Data yang sudah diunduh sebelumnya tidak ikut terhapus dari perangkat
          Anda.
        </p>

        <div v-if="!sudahDiconfirmasi" class="sheet-form">
          <AppField
            :label="`Ketik ${HAPUS_AKUN}`"
            for-id="konfirmasi-hapus"
            :hint="
              konfirmasi
                ? `Ketik persis ${HAPUS_AKUN}, huruf kapital semua.`
                : 'Tiga kata huruf kapital semua, persis seperti contoh di atas.'
            "
          >
            <AppInput
              id="konfirmasi-hapus"
              v-model="konfirmasi"
              autocomplete="off"
              :placeholder="HAPUS_AKUN"
              :invalid="konfirmasi.length > 0 && !bisaHapus"
            />
          </AppField>
        </div>

        <div v-else class="sheet-done">
          <AppIcon name="checkCircle" :size="20" :stroke-width="1.8" />
          <p>
            Seluruh data profil, transaksi, citra, dan cuplikan pajak Anda telah dihapus secara
            permanen.
          </p>
        </div>

        <template #footer>
          <AppButton v-if="!sudahDiconfirmasi" variant="ghost" @click="tutupSheet">Batal</AppButton>
          <AppButton
            v-if="!sudahDiconfirmasi"
            variant="danger"
            :disabled="!bisaHapus"
            @click="jalankanHapus"
          >
            Hapus permanen
          </AppButton>
          <AppButton v-else variant="primary" @click="tutupSheet">Tutup</AppButton>
        </template>
      </AppSheet>
    </template>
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

.onboarding-intro {
  padding: clamp(1rem, 4vw, 2rem);
  border: 1px solid var(--accent-line);
  border-radius: var(--r-lg);
  background: var(--accent-soft);
  color: var(--accent-soft-ink);
}

.onboarding-intro h2 {
  font: var(--t-title-2);
  margin-bottom: var(--s-2);
}

/* ---- Identity ---------------------------------------------------------- */

.lede {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--s-4);
}

.avatar {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  flex: none;
  border-radius: var(--r-full);
  background: var(--accent-soft);
  color: var(--accent-soft-ink);
  border: 1px solid var(--accent-line);
  font: var(--t-title-2);
  letter-spacing: var(--track-title-2);
  font-weight: 600;
}

.ident {
  flex: 1 1 12rem;
  min-width: 0;
}

.t1 {
  font: var(--t-title-1);
  letter-spacing: var(--track-title-1);
}

.sub {
  font: var(--t-body);
  color: var(--ink-2);
  margin-top: var(--s-1);
}

.tier {
  flex: none;
}

@media (min-width: 560px) {
  .tier {
    margin-left: auto;
  }
}

/* ---- Read-only rows ---------------------------------------------------- */

.baca {
  display: flex;
  flex-direction: column;
}

.baca-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-4);
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--hairline);
}

.baca-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.baca-row:first-child {
  padding-top: 0;
}

.nilai {
  font: var(--t-body);
  color: var(--ink);
  text-align: right;
  overflow-wrap: anywhere;
}

.riwayat {
  margin-top: var(--s-5);
  padding-top: var(--s-4);
  border-top: 1px solid var(--hairline);
}

.riwayat-ringkas {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  font: var(--t-label);
  font-weight: 600;
  color: var(--ink-2);
  list-style: none;
  padding: var(--s-1) 0;
}

.riwayat-ringkas::-webkit-details-marker {
  display: none;
}

.riwayat-ringkas::before {
  content: "";
  width: 0.4375rem;
  height: 0.4375rem;
  border-right: 1.75px solid currentColor;
  border-bottom: 1.75px solid currentColor;
  transform: rotate(-45deg);
  transition: transform var(--t-fast) var(--ease-out-soft);
}

.riwayat[open] > .riwayat-ringkas::before {
  transform: rotate(45deg);
}

.riwayat-ringkas:hover {
  color: var(--ink);
}

.riwayat-ringkas:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
  border-radius: var(--r-xs);
}

.riwayat-daftar {
  margin-top: var(--s-3);
}

.riwayat-nilai {
  font: var(--t-body-sm);
  color: var(--ink-2);
  text-align: right;
  overflow-wrap: anywhere;
}

.baca .u-label {
  font: var(--t-label);
  letter-spacing: var(--track-label);
}

/* ---- Edit mode --------------------------------------------------------- */

.form {
  display: flex;
  flex-direction: column;
  gap: var(--s-5);
}

/* Clean typographic section dividers inside the profile card (no nested card borders). */
.sek {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
  padding-top: var(--s-5);
  border-top: 1px solid var(--hairline);
}

.form > .sek:first-child {
  padding-top: 0;
  border-top: 0;
}

.sek-head {
  display: flex;
  flex-direction: column;
  gap: var(--s-1);
}

.sek-judul {
  font: var(--t-title-3);
  letter-spacing: var(--track-title-3);
  color: var(--ink);
}

.sek-sub {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
}

.rincian {
  border-top: 1px solid var(--hairline);
  padding-top: var(--s-3);
}

.rincian summary {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  color: var(--accent);
  font: var(--t-label);
  font-weight: 600;
  padding: var(--s-2) 0;
  list-style: none;
}

.rincian summary::-webkit-details-marker {
  display: none;
}

.rincian summary::before {
  content: "";
  width: 0.4375rem;
  height: 0.4375rem;
  border-right: 1.75px solid currentColor;
  border-bottom: 1.75px solid currentColor;
  transform: rotate(-45deg);
  transition: transform var(--t-fast) var(--ease-out-soft);
}

.rincian[open] > summary::before {
  transform: rotate(45deg);
}

.rincian summary:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
  border-radius: var(--r-xs);
}

.rincian-isi {
  display: flex;
  flex-direction: column;
  gap: var(--s-6);
  padding-top: var(--s-4);
}

.aksi-bawah {
  padding-top: var(--s-4);
  border-top: 1px solid var(--hairline);
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-5);
}

.lebar {
  min-width: 0;
}

@media (min-width: 720px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .lebar {
    grid-column: 1 / -1;
  }
}

/* Labels are body-size controls text (14px), not the 13px utility label. */
.form :deep(.lab .u-label),
.sheet-form :deep(.lab .u-label) {
  font: var(--t-label);
  letter-spacing: var(--track-label);
}

.aksi {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-3);
}

.aksi > * {
  flex: 1 1 auto;
}

@media (min-width: 560px) {
  .aksi {
    justify-content: flex-end;
  }

  .aksi > * {
    flex: none;
  }
}

.demo-cat {
  font: var(--t-caption);
  color: var(--ink-3);
  line-height: 1.45;
}

/* ---- Rows with a trailing control -------------------------------------- */

.baris-grup {
  display: flex;
  flex-direction: column;
  margin-top: var(--s-5);
  border-top: 1px solid var(--hairline);
}

.baris-tunggal {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  padding: var(--s-4) 0;
  border-bottom: 1px solid var(--hairline);
}

.baris-tunggal:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.baris-teks {
  flex: 1 1 12rem;
  min-width: 0;
}

.baris-judul {
  font: var(--t-label);
  font-weight: 600;
  letter-spacing: var(--track-label);
  color: var(--ink);
}

.baris-sub {
  font: var(--t-body-sm);
  color: var(--ink-3);
  line-height: 1.45;
  margin-top: var(--s-1);
}

/* ---- Appearance -------------------------------------------------------- */

.tema {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: var(--s-4);
}

.tema-ic {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  flex: none;
  border-radius: var(--r-md);
  background: var(--accent-soft);
  color: var(--accent-soft-ink);
}

.tema-teks {
  flex: 1 1 12rem;
  min-width: 0;
}

.tema-seg {
  flex: 1 1 100%;
}

@media (min-width: 560px) {
  .tema-seg {
    flex: 0 1 11rem;
    margin-left: auto;
  }
}

/* Controls in the rows above reach 44px on a phone. */
@media (max-width: 767px) {
  .baris-tunggal :deep(button),
  .baris-tunggal :deep(a),
  .tema-seg :deep(button),
  .kunci-row :deep(button),
  .kunci :deep(button) {
    min-height: 2.75rem;
  }
}

/* ---- Security detail --------------------------------------------------- */

.kunci {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline);
}

.kunci-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-4);
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--hairline);
  font: var(--t-body-sm);
  color: var(--ink);
}

.kunci-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.kunci-sub {
  display: block;
  font: var(--t-caption);
  color: var(--ink-3);
  margin-top: var(--s-1);
}

/* ---- Danger ------------------------------------------------------------ */

.bahaya {
  border-color: var(--cat-ask-line);
}

.bahaya-row {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: var(--s-4);
}

.bahaya-row .baris-teks {
  flex: 1 1 14rem;
}

@media (min-width: 560px) {
  .bahaya-row {
    flex-wrap: nowrap;
  }
}

/* ---- Sheet ------------------------------------------------------------- */

.sheet-teks {
  font: var(--t-body);
  color: var(--ink-2);
  line-height: 1.55;
}

.sheet-form {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
  margin-top: var(--s-5);
}

.sheet-cat {
  font: var(--t-caption);
  color: var(--ink-3);
  line-height: 1.45;
}

.sheet-done {
  display: flex;
  align-items: flex-start;
  gap: var(--s-3);
  color: var(--accent);
}

.sheet-done p {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
}
.peringatan-pasangan {
  margin: var(--s-2) 0 0;
  padding: var(--s-3);
  border: 1px solid var(--cat-ask-line);
  border-radius: var(--r-md);
  background: var(--cat-ask-bg);
  color: var(--cat-ask-ink);
  font: var(--t-body-sm);
  line-height: 1.5;
}
</style>
