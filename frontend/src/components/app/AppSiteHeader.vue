<script setup lang="ts">
/** Workspace navigation with a desktop sidebar and a mobile disclosure. */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppIcon from "@/components/ui/AppIcon.vue";
import { useSessionStore } from "@/stores/session";
import { NAVIGASI } from "./tujuan";

const route = useRoute();
const router = useRouter();
const session = useSessionStore();

const menuOpen = ref(false);
const akunOpen = ref(false);
const menuButton = ref<HTMLButtonElement | null>(null);
const akunButton = ref<HTMLButtonElement | null>(null);
const headerEl = ref<HTMLElement | null>(null);

/** Does the current route sit at or under this destination? */
function dalam(path: string, tujuan: string) {
  return path === tujuan || path.startsWith(`${tujuan}/`);
}

/**
 * Only the most specific destination is current. `/transaksi/baru` is under
 * `/transaksi`, so a plain prefix test would mark two links as the current page.
 */
function aktif(path: string) {
  if (!dalam(route.path, path)) return false;
  return !NAVIGASI.some(
    (t) => t.to !== path && t.to.length > path.length && dalam(route.path, t.to),
  );
}

function tutupSemua(fokus?: HTMLButtonElement | null) {
  const adaYangTerbuka = menuOpen.value || akunOpen.value;
  menuOpen.value = false;
  akunOpen.value = false;
  if (adaYangTerbuka && fokus) fokus.focus();
}

function toggleMenu() {
  akunOpen.value = false;
  menuOpen.value = !menuOpen.value;
}

function toggleAkun() {
  menuOpen.value = false;
  akunOpen.value = !akunOpen.value;
}

function onKey(e: KeyboardEvent) {
  if (e.key !== "Escape") return;
  if (menuOpen.value) tutupSemua(menuButton.value);
  else if (akunOpen.value) tutupSemua(akunButton.value);
}

function onOutside(e: MouseEvent) {
  if (!headerEl.value) return;
  if (!headerEl.value.contains(e.target as Node)) tutupSemua();
}

// A route change means the user has arrived somewhere, so any open panel is stale.
watch(
  () => route.fullPath,
  () => tutupSemua(),
);

onMounted(() => {
  document.addEventListener("keydown", onKey);
  document.addEventListener("click", onOutside);
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", onKey);
  document.removeEventListener("click", onOutside);
});

async function keluar() {
  tutupSemua();
  await session.keluar();
  await router.push("/");
}

function ubahTema() {
  session.toggleTheme();
  tutupSemua(akunButton.value);
}
</script>

<template>
  <header ref="headerEl" class="site-header">
    <div class="inner">
      <RouterLink to="/dasbor" class="brand" aria-label="KlasifiPajak, beranda workspace">
        <span class="mark" aria-hidden="true">K</span>
        <span class="word">KlasifiPajak</span>
      </RouterLink>

      <div class="end">
        <button
          ref="menuButton"
          class="menu-btn"
          type="button"
          aria-controls="menu-utama"
          :aria-expanded="menuOpen ? 'true' : 'false'"
          @click="toggleMenu"
        >
          <AppIcon :name="menuOpen ? 'tutup' : 'menu'" :size="20" :stroke-width="1.8" />
          <span>Menu</span>
        </button>

        <div class="akun">
          <button
            ref="akunButton"
            class="avatar"
            type="button"
            aria-controls="menu-akun"
            :aria-expanded="akunOpen ? 'true' : 'false'"
            :aria-label="`Akun ${session.tampilanNama || ''}`.trim()"
            @click="toggleAkun"
          >
            {{ session.inisial }}
          </button>

          <div v-show="akunOpen" id="menu-akun" class="pop" aria-label="Menu akun">
            <p class="who">
              <strong>{{ session.tampilanNama }}</strong>
              <span>{{ session.user?.email ?? "" }}</span>
            </p>
            <RouterLink to="/profil" class="item" @click="tutupSemua()">
              <AppIcon name="profil" :size="18" :stroke-width="1.7" />
              Profil
            </RouterLink>
            <RouterLink to="/kuota" class="item" @click="tutupSemua()">
              <AppIcon name="kuota" :size="18" :stroke-width="1.7" />
              Kuota
            </RouterLink>
            <button class="item" type="button" @click="ubahTema">
              <AppIcon
                :name="session.theme === 'dark' ? 'matahari' : 'bulan'"
                :size="18"
                :stroke-width="1.7"
              />
              {{ session.theme === "dark" ? "Tampilan terang" : "Tampilan gelap" }}
            </button>
            <div class="sep" />
            <button class="item" type="button" @click="keluar">
              <AppIcon name="logout" :size="18" :stroke-width="1.7" />
              Keluar
            </button>
          </div>
        </div>
      </div>
    </div>

    <nav class="nav" aria-label="Navigasi ruang kerja">
      <RouterLink
        v-for="t in NAVIGASI"
        :key="t.to"
        :to="t.to"
        class="link"
        :class="{ on: aktif(t.to), action: t.action }"
        :aria-current="aktif(t.to) ? 'page' : undefined"
      >
        <AppIcon :name="t.icon" :size="20" />
        {{ t.label }}
      </RouterLink>
    </nav>

    <div id="menu-utama" v-show="menuOpen" class="drawer">
      <nav class="drawer-nav" aria-label="Menu utama">
        <RouterLink
          v-for="t in NAVIGASI"
          :key="t.to"
          :to="t.to"
          class="link"
          :class="{ on: aktif(t.to), action: t.action }"
          :aria-current="aktif(t.to) ? 'page' : undefined"
          @click="tutupSemua(menuButton)"
        >
          <AppIcon :name="t.icon" :size="20" />
          {{ t.label }}
        </RouterLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--surface);
  border-bottom: 1px solid var(--hairline);
}

.inner {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  height: var(--header-h);
  padding-inline: max(var(--gutter), env(safe-area-inset-left))
    max(var(--gutter), env(safe-area-inset-right));
}

@media (min-width: 880px) {
  .inner {
    padding-inline: var(--s-6);
  }
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 2.75rem;
  flex: none;
  color: var(--ink);
  border-radius: var(--r-md);
}

.mark {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--r-md);
  background: var(--accent);
  color: var(--accent-ink);
  font: 600 0.9375rem/1 var(--font-sans);
}

.word {
  font: var(--t-title-3);
  white-space: nowrap;
}

.nav {
  display: none;
}

.link {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  min-height: 2.75rem;
  padding-inline: var(--s-3);
  border-radius: var(--r-md);
  font: var(--t-label);
  color: var(--ink-2);
  white-space: nowrap;
  transition:
    color var(--t-fast) var(--ease-out-soft),
    background-color var(--t-fast) var(--ease-out-soft);
}

.link:hover {
  color: var(--ink);
  background: var(--surface-sunken);
}

.link.on {
  color: var(--accent-soft-ink);
  background: var(--accent-soft);
  font-weight: 600;
}

.link.action {
  margin-block: var(--s-1);
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 600;
}

.link.action:hover {
  background: var(--accent-hover);
}

.link.action.on {
  box-shadow:
    inset 0 0 0 2px var(--accent-soft),
    inset 0 0 0 3px var(--accent-soft-ink);
}

.end {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  margin-left: auto;
  flex: none;
}

.menu-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  height: 2.75rem;
  padding-inline: var(--s-3);
  border: 1px solid var(--field-line);
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--ink);
  font: var(--t-label);
}

.menu-btn:hover {
  background: var(--surface-sunken);
}

.akun {
  position: relative;
}

.avatar {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: var(--r-full);
  background: var(--accent-soft);
  color: var(--accent-soft-ink);
  font: 600 0.875rem/1 var(--font-sans);
}

.avatar:hover {
  background: var(--accent-line);
}

.pop {
  position: absolute;
  right: 0;
  top: calc(100% + var(--s-2));
  width: min(16rem, calc(100vw - var(--gutter) * 2));
  max-height: calc(100dvh - var(--header-h) - var(--s-4));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--s-2);
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: var(--r-lg);
  box-shadow: var(--shadow-2);
}

.who {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: var(--s-2) var(--s-3) var(--s-3);
}

.who strong {
  font: var(--t-label);
}

.who span {
  font: var(--t-body-sm);
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sep {
  height: 1px;
  background: var(--hairline);
  margin: var(--s-1) 0;
}

.item {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  width: 100%;
  min-height: 2.75rem;
  padding: 0 var(--s-3);
  border-radius: var(--r-sm);
  font: var(--t-label);
  color: var(--ink-2);
  text-align: left;
}

.item:hover {
  background: var(--surface-sunken);
  color: var(--ink);
}

/* Mobile panel: full width, directly under the header. */
.drawer {
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  max-height: calc(100dvh - var(--header-h));
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--surface);
  border-bottom: 1px solid var(--hairline);
  box-shadow: var(--shadow-2);
}

.drawer-nav {
  display: flex;
  flex-direction: column;
  gap: var(--s-1);
  padding: var(--s-3) max(var(--gutter), env(safe-area-inset-left))
    max(var(--s-4), env(safe-area-inset-bottom)) max(var(--gutter), env(safe-area-inset-right));
}

@media (min-width: 1120px) {
  .nav {
    position: fixed;
    inset: calc(var(--header-h) + 1px) auto 0 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    width: var(--sidebar-w);
    padding: var(--s-5) var(--s-4);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--surface);
    border-inline-end: 1px solid var(--hairline);
  }

  .menu-btn {
    display: none;
  }

  .drawer {
    display: none !important;
  }
}
</style>
