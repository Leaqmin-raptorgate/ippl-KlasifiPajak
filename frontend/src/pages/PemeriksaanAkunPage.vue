<script setup lang="ts">
/** Recover from a session or profile check that could not reach the service. */
import { useRoute, useRouter } from "vue-router";
import { useSessionStore } from "@/stores/session";
import { useProfilStore } from "@/stores/profil";
import { safeDestination } from "@/lib/flow";
import AppButton from "@/components/ui/AppButton.vue";
const route = useRoute();
const router = useRouter();
const session = useSessionStore();
async function cobaLagi() {
  session.siap = false;
  useProfilStore().bersihkan();
  await router.replace(safeDestination(route.query.lanjut));
}
</script>
<template>
  <main class="page">
    <h1>Akun belum dapat diperiksa</h1>
    <p>Periksa koneksi Anda, lalu coba lagi.</p>
    <AppButton variant="primary" @click="cobaLagi">Coba lagi</AppButton>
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
