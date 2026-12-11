<script setup lang="ts">
/** Cited static guidance selected by the server for this profile and its totals. */
import AppCard from "@/components/ui/AppCard.vue";
import { tanggalPanjang } from "@/lib/format";
import { usePanduanStore } from "@/stores/panduan";

const store = usePanduanStore();
</script>

<template>
  <AppCard v-if="store.panduan" title="Panduan untuk profil Anda" inset>
    <p class="stamp">
      Ruleset {{ store.panduan.ruleset_id }} · berlaku
      {{ tanggalPanjang(store.panduan.effective_date) }}
    </p>
    <details v-if="store.panduan.items.length" class="panduan-lipat">
      <summary class="panduan-ringkas">
        Lihat {{ store.panduan.items.length }} catatan panduan yang berlaku
      </summary>
      <ul class="items">
        <li v-for="item in store.panduan.items" :key="item.id" class="item">
          <p class="item-teks">{{ item.text }}</p>
          <p class="citation">Rujukan: {{ item.citation }}</p>
        </li>
      </ul>
    </details>
    <p v-else class="empty">Belum ada panduan tambahan untuk profil dan data saat ini.</p>
    <p class="disclaimer">{{ store.panduan.disclaimer }}</p>
  </AppCard>
  <p v-else-if="store.pesan" class="error" role="status">{{ store.pesan }}</p>
</template>

<style scoped>
.stamp,
.empty {
  color: var(--ink-2);
  font: var(--t-body-sm);
}

.citation {
  color: var(--ink-3);
  font: var(--t-caption);
}

.panduan-lipat {
  margin-top: var(--s-3);
}

.panduan-ringkas {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 2.25rem;
  color: var(--accent);
  font: var(--t-label);
  font-weight: 600;
  list-style: none;
}

.panduan-ringkas::-webkit-details-marker {
  display: none;
}

.panduan-ringkas::before {
  content: "";
  width: 0.4375rem;
  height: 0.4375rem;
  border-right: 1.75px solid currentColor;
  border-bottom: 1.75px solid currentColor;
  transform: rotate(-45deg);
  transition: transform var(--t-fast) var(--ease-out-soft);
}

.panduan-lipat[open] > .panduan-ringkas::before {
  transform: rotate(45deg);
}

.panduan-ringkas:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
  border-radius: var(--r-xs);
}

.items {
  display: grid;
  gap: var(--s-3);
  margin: var(--s-3) 0 0;
  padding: 0;
  list-style: none;
}

.item {
  padding: var(--s-3) var(--s-4);
  border-radius: var(--r-md);
  background: var(--surface);
  border: 1px solid var(--hairline);
}

.item p {
  margin: 0;
}

.item-teks {
  font: var(--t-body-sm);
  color: var(--ink);
  line-height: 1.55;
}

.item .citation {
  margin-top: var(--s-1);
}

.disclaimer {
  margin: var(--s-4) 0 0;
  padding-top: var(--s-3);
  border-top: 1px solid var(--hairline);
  color: var(--ink-2);
  font: var(--t-caption);
}

.error {
  color: var(--ink-3);
  font: var(--t-caption);
}
</style>
