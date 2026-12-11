<script setup lang="ts">
/** Quotas and the monthly plan. Numbers come from the API, not a local cap. */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AppButton from "@/components/ui/AppButton.vue";
import AppCard from "@/components/ui/AppCard.vue";
import AppIcon from "@/components/ui/AppIcon.vue";
import AppMeter from "@/components/ui/AppMeter.vue";
import AppPill from "@/components/ui/AppPill.vue";
import AppSegmented from "@/components/ui/AppSegmented.vue";
import WorkpaperNote from "@/components/app/WorkpaperNote.vue";
import { ApiFailure } from "@/lib/api";
import { CAPABILITIES } from "@/lib/capabilities";
import { PUBLIC_RULESET } from "@/lib/domain";
import { rupiah, tanggalPanjang } from "@/lib/format";
import { useKuotaStore } from "@/stores/kuota";
import { useSessionStore } from "@/stores/session";

const session = useSessionStore();
const kuota = useKuotaStore();
const route = useRoute();
const galat = ref("");
const alasanOcrBerbayar = computed(() => route.query.alasan === "ocr_berbayar" && !kuota.berbayar);

const temaOpsi = [
  { value: "light", label: "Terang" },
  { value: "dark", label: "Gelap" },
];

const chat = computed(() => kuota.quotas?.assistant_chat);
const ai = computed(() => kuota.quotas?.ai_classification);
const rencana = computed(() => kuota.status?.available_plans?.[0]);
const berlakuSampai = computed(() => {
  const iso = kuota.status?.valid_until_local || kuota.status?.valid_until_utc;
  return iso ? tanggalPanjang(iso) : "";
});
const harga = computed(() =>
  rencana.value?.price_idr != null ? rupiah(rencana.value.price_idr) : "—",
);

function statusLabel(status?: string): string {
  if (status === "active") return "Aktif";
  if (status === "exhausted") return "Habis";
  return status || "—";
}

function statusPesanan(status: string): string {
  if (status === "pending") return "Menunggu bayar";
  if (status === "settlement") return "Lunas";
  if (status === "expire") return "Kedaluwarsa";
  if (status === "fail") return "Gagal";
  return status;
}

const ULANG_MAKS = 4;
const ULANG_JEDA_MS = 3000;
const mengonfirmasi = ref(false);
const belumTerkonfirmasi = ref(false);
let tidakAktif = false;
let pewaktu: ReturnType<typeof setTimeout> | null = null;
let generasiUlang = 0;

function hentikanUlang() {
  generasiUlang += 1;
  if (pewaktu) clearTimeout(pewaktu);
  pewaktu = null;
  mengonfirmasi.value = false;
}

/** Treat callback parameters only as an identity hint, never as payment proof. */
const idPesanan = computed(() => {
  const own = route.query.pesanan;
  const provider = route.query.order_id;
  const valid = (value: unknown): value is string =>
    typeof value === "string" && /^[A-Za-z0-9._~-]{1,50}$/.test(value);
  if ((own != null && !valid(own)) || (provider != null && !valid(provider))) return null;
  if (own && provider && own !== provider) return null;
  return valid(own) ? own : valid(provider) ? provider : null;
});
const pesananKembali = computed(() =>
  idPesanan.value ? kuota.orders.find((order) => order.order_id === idPesanan.value) : undefined,
);
function masihBerlaku(order: { status: string; expires_at_utc?: string }): boolean {
  return (
    order.status === "pending" &&
    !!order.expires_at_utc &&
    Date.parse(order.expires_at_utc) > Date.now()
  );
}
function statusTampil(order: { status: string; expires_at_utc?: string }): string {
  if (
    order.status === "pending" &&
    order.expires_at_utc &&
    Date.parse(order.expires_at_utc) <= Date.now()
  )
    return "Kedaluwarsa";
  return statusPesanan(order.status);
}
const pesananLanjut = computed(() => {
  const candidates =
    route.name === "langganan-kembali"
      ? pesananKembali.value
        ? [pesananKembali.value]
        : []
      : kuota.orders;
  return candidates.find((order) => masihBerlaku(order) && !!order.payment_url);
});

/** Poll the selected order only; account access may come from an older order. */
function jadwalkanUlang(sisa: number) {
  const order = pesananKembali.value;
  if (
    tidakAktif ||
    route.name !== "langganan-kembali" ||
    !order ||
    !masihBerlaku(order) ||
    sisa <= 0
  ) {
    belumTerkonfirmasi.value = !tidakAktif && !!order && masihBerlaku(order) && sisa <= 0;
    hentikanUlang();
    return;
  }
  mengonfirmasi.value = true;
  const generasi = generasiUlang;
  pewaktu = setTimeout(async () => {
    pewaktu = null;
    await kuota.muat(true);
    if (generasi === generasiUlang && route.name === "langganan-kembali") jadwalkanUlang(sisa - 1);
  }, ULANG_JEDA_MS);
}
async function cekStatus() {
  hentikanUlang();
  belumTerkonfirmasi.value = false;
  const generasi = generasiUlang;
  await kuota.muat(true);
  if (generasi === generasiUlang && route.name === "langganan-kembali") jadwalkanUlang(ULANG_MAKS);
}
function lanjutBayar(url: string) {
  window.location.assign(url);
}

/** A page restored from the back/forward cache keeps the order guard set and may show old data. */
function saatDitampilkan(event: PageTransitionEvent) {
  if (!event.persisted) return;
  kuota.lepasPesanan();
  void kuota.muat(true);
}

onMounted(async () => {
  window.addEventListener("pageshow", saatDitampilkan);
  const generasi = generasiUlang;
  await kuota.muat();
  if (generasi === generasiUlang && route.name === "langganan-kembali" && !tidakAktif) {
    jadwalkanUlang(ULANG_MAKS);
  }
});

watch(
  () => route.fullPath,
  async () => {
    hentikanUlang();
    belumTerkonfirmasi.value = false;
    if (route.name === "langganan-kembali") {
      const generasi = generasiUlang;
      await kuota.muat(true);
      if (generasi === generasiUlang) jadwalkanUlang(ULANG_MAKS);
    }
  },
);

onBeforeUnmount(() => {
  tidakAktif = true;
  window.removeEventListener("pageshow", saatDitampilkan);
  hentikanUlang();
});

async function bayar() {
  galat.value = "";
  try {
    await kuota.buatPesanan(rencana.value?.plan_id || "monthly_25k");
  } catch (error) {
    galat.value = error instanceof ApiFailure ? error.message : "Pesanan gagal dibuat.";
  }
}

function gantiTema(nilai: string) {
  session.setTheme(nilai === "dark" ? "dark" : "light");
}
</script>

<template>
  <div class="page">
    <p class="sub intro">
      Kuota klasifikasi AI dan asisten. Tidak ada batas jumlah transaksi.
      <template v-if="route.name === 'langganan-kembali'">
        Status dibaca ulang setelah kembali dari gerbang.</template
      >
    </p>

    <section aria-labelledby="h-paket">
      <div class="sec-head">
        <div>
          <p class="u-eyebrow">Status akun</p>
          <h3 id="h-paket" class="t3">Tingkat akun dan paket</h3>
        </div>
      </div>

      <p v-if="alasanOcrBerbayar" class="alasan-notice" role="status">
        Unggah struk hanya untuk akun berbayar aktif.
      </p>

      <div class="plans">
        <AppCard class="plan" :class="{ on: kuota.berbayar }">
          <div class="plan-top">
            <h4 class="plan-nama">
              Akun
              {{
                kuota.berbayar
                  ? "Berbayar aktif"
                  : kuota.status?.subscription_tier === "kedaluwarsa"
                    ? "Berakhir"
                    : kuota.status
                      ? "Gratis"
                      : "belum dimuat"
              }}
            </h4>
            <AppPill
              v-if="kuota.status"
              tone="accent"
              size="sm"
              :label="kuota.status.subscription_tier === 'berbayar' ? 'Berbayar' : 'Gratis'"
              icon="checkCircle"
            />
          </div>
          <div class="plan-harga">
            <p v-if="!kuota.berbayar" class="harga-label">Paket berbayar</p>
            <p class="harga figure">{{ harga }} / 30 hari</p>
            <p class="harga-cat">Paket berbayar mencakup unggah struk OCR dan ekspor PDF.</p>
            <p v-if="kuota.berbayar && berlakuSampai" class="harga-cat">
              Akses aktif sampai {{ berlakuSampai }}.
            </p>
            <p v-if="kuota.status?.payment_environment === 'sandbox'" class="harga-cat">
              Mode uji. Pembayaran menggunakan simulator Midtrans.
              <a
                href="https://docs.midtrans.com/docs/testing-payment-on-sandbox"
                target="_blank"
                rel="noopener noreferrer"
                >Panduan simulator</a
              >
            </p>
          </div>
          <div
            v-if="route.name === 'langganan-kembali'"
            aria-label="Status pembayaran"
            role="status"
          >
            <p v-if="!kuota.pesananDimuat">Memuat status pesanan…</p>
            <p v-else-if="kuota.galatPesanan">Status pesanan belum dapat dimuat.</p>
            <p v-else-if="pesananKembali">Status pembayaran: {{ statusTampil(pesananKembali) }}</p>
            <p v-else>Pesanan belum dapat dicocokkan. Periksa riwayat pesanan di bawah.</p>
            <p v-if="mengonfirmasi">Memeriksa status pembayaran…</p>
            <p v-else-if="belumTerkonfirmasi">Status belum berubah. Periksa lagi nanti.</p>
            <AppButton variant="outline" size="sm" @click="cekStatus">Cek status lagi</AppButton>
          </div>
          <p v-if="kuota.pesan || galat || kuota.bayarPesan" class="plan-tag" role="alert">
            {{ galat || kuota.bayarPesan || kuota.pesan }}
          </p>
          <div v-if="CAPABILITIES.subscriptionPurchase" class="plan-cta">
            <AppButton
              v-if="pesananLanjut?.payment_url"
              variant="primary"
              block
              @click="lanjutBayar(pesananLanjut.payment_url)"
              >Lanjutkan pembayaran</AppButton
            >
            <AppButton
              v-else
              variant="primary"
              block
              :disabled="kuota.memproses || !rencana"
              @click="bayar"
              >{{
                kuota.memproses
                  ? "Membuat tautan bayar…"
                  : pesananKembali &&
                      (["fail", "expire"].includes(pesananKembali.status) ||
                        statusTampil(pesananKembali) === "Kedaluwarsa")
                    ? "Coba lagi"
                    : kuota.berbayar
                      ? "Perpanjang 30 hari"
                      : `Pilih paket ${harga}`
              }}</AppButton
            >
          </div>
          <p v-else-if="!kuota.berbayar" class="plan-tag">
            Paket berbayar ({{ harga }} / 30 hari) sedang disiapkan dan akan segera tersedia.
          </p>
          <h3
            v-if="CAPABILITIES.subscriptionPurchase && kuota.orders.length"
            id="h-pesanan"
            class="t3"
          >
            Riwayat pesanan
          </h3>
          <ul
            v-if="CAPABILITIES.subscriptionPurchase && kuota.orders.length"
            class="fitur fitur-pesanan"
            aria-labelledby="h-pesanan"
          >
            <li v-for="order in kuota.orders" :key="order.order_id">
              <span class="fitur-label" :title="order.order_id">{{ order.order_id }}</span>
              <span class="fitur-nilai"
                >{{ statusTampil(order) }} · {{ rupiah(order.amount_idr)
                }}<template v-if="order.created_at">
                  · {{ tanggalPanjang(order.created_at) }}</template
                ></span
              >
            </li>
          </ul>
          <p class="plan-kaki">
            Paket tidak mengubah tarif atau dasar perhitungan {{ PUBLIC_RULESET.nama }}.
          </p>
        </AppCard>
      </div>
    </section>

    <section class="meter-grid" aria-label="Pemakaian bulan ini">
      <AppCard>
        <div class="angka">
          <p class="besar figure">{{ chat ? chat.used : "—" }}</p>
          <p class="dari">
            terpakai dari {{ chat ? chat.limit : "—" }} jawaban asisten
            <template v-if="chat"> · sisa {{ Math.max(0, chat.limit - chat.used) }} </template>
          </p>
        </div>
        <AppMeter
          v-if="chat"
          class="meter"
          :value="chat.used"
          :max="chat.limit"
          label="Jawaban asisten"
          :caption="statusLabel(chat.status)"
        >
          Reset
          {{ kuota.quotas ? tanggalPanjang(kuota.quotas.reset_timestamp_utc) : "belum dimuat" }} ({{
            kuota.quotas?.timezone
          }}).
        </AppMeter>
      </AppCard>

      <AppCard>
        <div class="angka">
          <p class="besar figure">{{ ai ? ai.used : "—" }}</p>
          <p class="dari">
            terpakai dari {{ ai ? ai.limit : "—" }} klasifikasi AI
            <template v-if="ai"> · sisa {{ Math.max(0, ai.limit - ai.used) }} </template>
          </p>
        </div>
        <AppMeter
          v-if="ai"
          class="meter"
          :value="ai.used"
          :max="ai.limit"
          label="Klasifikasi AI"
          :caption="statusLabel(ai.status)"
        >
          Habisnya kuota tidak menolak pencatatan transaksi. Baris tetap tersimpan dan menunggu
          klarifikasi.
        </AppMeter>
      </AppCard>
    </section>

    <AppCard title="Tampilan" subtitle="Disimpan di perangkat ini dan berlaku untuk semua halaman.">
      <div class="tema">
        <span class="tema-ic">
          <AppIcon
            :name="session.theme === 'dark' ? 'bulan' : 'matahari'"
            :size="18"
            :stroke-width="1.7"
          />
        </span>
        <div class="tema-teks">
          <p class="tema-judul">Tema</p>
          <p class="tema-sub">Mode gelap mengurangi silau saat dipakai pada malam hari.</p>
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

    <WorkpaperNote />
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

/* Intro under the shell's h1. The page name is not repeated here. */
.intro {
  font: var(--t-body);
  color: var(--ink-2);
  max-width: 40rem;
}

/* ---- Current usage --------------------------------------------------- */

.meter-grid {
  display: grid;
  gap: var(--s-4);
  grid-template-columns: 1fr;
}

@media (min-width: 768px) {
  .meter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--s-6);
  }
}

.angka {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: var(--s-2);
}

.besar {
  font: var(--t-figure);
  letter-spacing: -0.02em;
}

@media (min-width: 768px) {
  .besar {
    font-size: 1.75rem;
  }
}

.dari {
  font: var(--t-body-sm);
  color: var(--ink-3);
}

.meter {
  margin-top: var(--s-5);
}

/* ---- Plans ------------------------------------------------------------ */

.sec-head {
  margin-bottom: var(--s-4);
}

.alasan-notice {
  padding: var(--s-3) var(--s-4);
  margin-bottom: var(--s-4);
  border-radius: var(--r-md);
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  color: var(--warn-ink);
  font: var(--t-body-sm);
  line-height: 1.5;
}

.t3 {
  font: var(--t-title-3);
  letter-spacing: var(--track-title-3);
  margin-top: var(--s-1);
}

/* One plan card today: it takes the full width instead of half of a two-column grid. */
.plans {
  display: grid;
  gap: var(--s-4);
  grid-template-columns: minmax(0, 1fr);
}

.plan {
  display: flex;
  flex-direction: column;
  border-color: var(--hairline-strong);
}

.plan.on {
  border-color: var(--accent-line);
}

.plan :deep(.body) {
  display: flex;
  flex-direction: column;
  gap: var(--s-4);
  flex: 1;
}

.plan-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
}

.plan-nama {
  font: var(--t-title-3);
  letter-spacing: var(--track-title-3);
}

.plan-harga {
  display: flex;
  flex-direction: column;
  gap: var(--s-1);
  padding-top: var(--s-3);
  border-top: 1px solid var(--hairline);
}

.harga-label {
  font: var(--t-label-sm);
  font-weight: 600;
  color: var(--ink-2);
}

.harga {
  font: var(--t-title-2);
  letter-spacing: var(--track-title-2);
}

.harga-cat {
  font: var(--t-body-sm);
  color: var(--ink-3);
  line-height: 1.45;
}

.plan-tag {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
}

.fitur {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--hairline);
}

.fitur li {
  display: flex;
  align-items: flex-start;
  gap: var(--s-3);
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--hairline);
  color: var(--accent);
}

.fitur li.off {
  color: var(--ink-3);
}

.fitur-label {
  font: var(--t-body-sm);
  color: var(--ink);
  flex: 1;
  min-width: 0;
}

.fitur-nilai {
  font: var(--t-body-sm);
  color: var(--ink-2);
  text-align: right;
  flex: none;
  max-width: 45%;
}

.fitur li.off .fitur-nilai {
  color: var(--ink-3);
}

/* Order history rows: long ids must wrap and never overlap the status text. */
.fitur-pesanan li {
  flex-wrap: wrap;
  justify-content: space-between;
  color: var(--ink);
}

.fitur-pesanan .fitur-label {
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
}

.fitur-pesanan .fitur-nilai {
  flex: 0 1 auto;
  max-width: 100%;
  white-space: nowrap;
}

.plan-cta {
  margin-top: auto;
  max-width: 22rem;
}

.plan-kaki {
  font: var(--t-body-sm);
  color: var(--ink-3);
  line-height: 1.45;
  padding-top: var(--s-3);
  border-top: 1px solid var(--hairline);
}

.demo {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.5;
  margin-top: var(--s-4);
}

/* ---- Appearance ------------------------------------------------------- */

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
  flex: 1 1 14rem;
  min-width: 0;
}

.tema-judul {
  font: var(--t-label);
  font-weight: 600;
  letter-spacing: var(--track-label);
  color: var(--ink);
}

.tema-sub {
  font: var(--t-body-sm);
  color: var(--ink-2);
  line-height: 1.45;
  margin-top: var(--s-1);
}

.tema-seg {
  flex: 1 1 100%;
}

/* Segment options are 40px by default; a phone needs 44px targets. */
.tema-seg :deep(.opt) {
  height: 2.75rem;
}

@media (max-width: 639px) {
  .page :deep(.s-sm) {
    --btn-h: 2.75rem;
  }
}

.meter :deep(.fill) {
  animation: none;
}

@media (min-width: 560px) {
  .tema-seg {
    flex: 0 1 11rem;
    margin-left: auto;
  }
}
</style>
