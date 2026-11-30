<script setup lang="ts">
/** Confirm a single-use email verification link before password sign-in. */
import { ref } from "vue";
import { useSessionStore } from "@/stores/session";
import { tokenFromLocation } from "@/lib/flow";
import { ApiFailure } from "@/lib/api";
import AppButton from "@/components/ui/AppButton.vue";
const session = useSessionStore();
const token = ref(tokenFromLocation(window.location.hash, window.location.search));
if (token.value) window.history.replaceState(window.history.state, "", window.location.pathname);
const pesan = ref("");
const galat = ref("");
const sibuk = ref(false);
async function verifikasi() {
  sibuk.value = true;
  try {
    await session.verifikasiSurel(token.value);
    token.value = "";
    pesan.value = "Surel terverifikasi. Silakan masuk dengan kata sandi Anda.";
  } catch (error) {
    galat.value =
      error instanceof ApiFailure ? error.message : "Verifikasi gagal. Minta tautan baru.";
  } finally {
    sibuk.value = false;
  }
}
</script>
<template>
  <main class="page">
    <h1>Verifikasi surel</h1>
    <p v-if="pesan" role="status">{{ pesan }}</p>
    <p v-if="galat" role="alert">{{ galat }}</p>
    <p v-if="!token && !pesan">Tautan tidak tersedia. Minta tautan baru di halaman masuk.</p>
    <AppButton v-if="token" variant="primary" :disabled="sibuk" @click="verifikasi"
      >Verifikasi surel</AppButton
    >
    <AppButton v-else to="/masuk" variant="primary">Ke halaman masuk</AppButton>
  </main>
</template>
<style scoped>
.page {
  max-width: var(--canvas-max);
  margin: var(--s-10) auto;
  padding: var(--s-6);
  display: flex;
  flex-direction: column;
  gap: var(--s-6);
}
</style>
