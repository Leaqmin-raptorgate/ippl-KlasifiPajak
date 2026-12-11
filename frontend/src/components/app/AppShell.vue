<script setup lang="ts">
/** Public routes render on their own. Workspace routes share navigation and a content column. */
import { computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useKuotaStore } from "@/stores/kuota";
import { usePajakStore } from "@/stores/pajak";
import { useProfilStore } from "@/stores/profil";
import AppSiteFooter from "./AppSiteFooter.vue";
import AppSiteHeader from "./AppSiteHeader.vue";

const route = useRoute();
const bare = computed(() => route.meta.bare === true);
const judul = computed(() => (route.meta.title as string | undefined) ?? "KlasifiPajak");

onMounted(async () => {
  void useKuotaStore().muat();
  const profil = useProfilStore();
  await profil.muat();
  // The dashboard answers 404 until the tax-year profile exists. Skip it only for that case;
  // a failed profile read (503, dropped connection) must not leave the header without figures.
  if (!profil.belumAda) void usePajakStore().muat();
});
</script>

<template>
  <RouterView v-if="bare" v-slot="{ Component, route: slotRoute }">
    <div :key="slotRoute.path" class="route-stage">
      <component :is="Component" />
    </div>
  </RouterView>

  <div v-else class="shell">
    <a class="skip" href="#konten">Lewati ke konten utama</a>
    <AppSiteHeader />

    <div class="workspace">
      <main id="konten" class="main" tabindex="-1">
        <div class="column">
          <h1 class="page-title">{{ judul }}</h1>
          <RouterView v-slot="{ Component, route: slotRoute }">
            <div :key="slotRoute.path" class="route-stage">
              <component :is="Component" />
            </div>
          </RouterView>
        </div>
      </main>

      <AppSiteFooter />
    </div>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
}

.workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.skip {
  position: fixed;
  left: var(--s-4);
  top: var(--s-2);
  z-index: 60;
  padding: var(--s-2) var(--s-3);
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--hairline-strong);
  transform: translateY(-200%);
}

.skip:focus {
  transform: none;
}

.main {
  flex: 1;
  min-width: 0;
  width: 100%;
  max-width: var(--canvas-max);
  margin-inline: auto;
  padding: var(--s-6) max(var(--gutter), env(safe-area-inset-right)) var(--s-12)
    max(var(--gutter), env(safe-area-inset-left));
}

.main:focus {
  outline: none;
}

.column {
  display: flex;
  flex-direction: column;
  gap: var(--s-6);
  min-width: 0;
}

/* Pages set `margin-inline: auto`, which stops a flex child from stretching and
   lets it shrink to its content. Give every page root the full column width so
   a long unbroken label cannot widen the page past the viewport. */
.column > * {
  width: 100%;
  min-width: 0;
}

.page-title {
  font: var(--t-title-1);
  letter-spacing: var(--track-title-1);
  color: var(--ink);
}

@media (min-width: 880px) {
  .main {
    padding: var(--s-8) var(--s-6) var(--s-16);
  }
}

@media (min-width: 1120px) {
  .workspace {
    margin-inline-start: var(--sidebar-w);
  }

  .main {
    padding-inline: var(--s-8);
  }
}
</style>
