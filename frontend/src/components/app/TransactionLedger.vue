<script setup lang="ts">
/**
 * Transaction ledger.
 *
 * Transactions use compact cards on phones and aligned columns when the
 * ledger has enough room. The row content and keyboard order stay the same.
 */
import { computed } from "vue";
import AppIcon from "@/components/ui/AppIcon.vue";
import AppPill from "@/components/ui/AppPill.vue";
import SourceTag from "./SourceTag.vue";
import { KATEGORI_LABEL } from "@/lib/domain";
import { rupiahPlain, tanggalPendek } from "@/lib/format";
import type { Transaction } from "@/lib/wire";

const props = withDefaults(
  defineProps<{
    rows: Transaction[];
    emptyText?: string;
  }>(),
  { emptyText: "Tidak ada transaksi yang cocok dengan filter ini." },
);

const TONE: Record<string, "usaha" | "bebas" | "final" | "non" | "ask"> = {
  usaha: "usaha",
  pekerjaan_bebas: "bebas",
  already_final: "final",
  non_object: "non",
};

const emit = defineEmits<{ open: [id: string] }>();

const anyPending = computed(() => props.rows.some((r) => r.classification?.requires_clarification));
</script>

<template>
  <div class="ledger" :class="{ flagged: anyPending }">
    <div class="head" aria-hidden="true">
      <span>Tanggal</span>
      <span>Klien dan keterangan</span>
      <span class="num">Nominal</span>
      <span>Kategori</span>
      <span>Sumber</span>
      <span />
    </div>

    <ul class="rows">
      <li v-for="r in rows" :key="r.id">
        <button
          class="row"
          type="button"
          :aria-label="`${r.client_name}, ${r.description || 'tanpa deskripsi'}, ${rupiahPlain(r.amount_idr)} rupiah, ${r.classification?.requires_clarification ? 'Perlu klarifikasi' : KATEGORI_LABEL[r.category]}`"
          @click="emit('open', r.id)"
        >
          <span class="c date">
            <span class="d">{{ tanggalPendek(r.tx_date) }}</span>
          </span>

          <span class="c who">
            <span class="kl">{{ r.client_name }}</span>
            <span class="kt">{{ r.description }}</span>
            <span v-if="r.invoice_no" class="kb">
              <span class="npwp figure">{{ r.invoice_no }}</span>
            </span>
          </span>

          <span class="c amt num figure">{{ rupiahPlain(r.amount_idr) }}</span>

          <span class="c cat">
            <AppPill
              v-if="r.classification?.requires_clarification"
              tone="ask"
              label="Perlu klarifikasi"
              icon="helpCircle"
              attention
              size="sm"
            />
            <AppPill
              v-else
              :tone="TONE[r.category]"
              :label="KATEGORI_LABEL[r.category]"
              size="sm"
            />
          </span>

          <span class="c src">
            <span v-if="r.classification?.requires_clarification" class="menunggu-tag"
              >Menunggu</span
            >
            <SourceTag v-else :sumber="r.source" />
          </span>

          <span class="c go"><AppIcon name="chevronRight" :size="16" :stroke-width="1.8" /></span>
        </button>
      </li>

      <li v-if="rows.length === 0" class="empty">
        {{ emptyText }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.ledger {
  container-type: inline-size;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: var(--r-lg);
}

.head {
  display: none;
}

.rows {
  display: flex;
  flex-direction: column;
}

.row {
  display: grid;
  grid-template-areas:
    "date go"
    "who who"
    "amt amt"
    "cat src";
  grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
  align-items: center;
  gap: var(--s-2) var(--s-3);
  width: 100%;
  padding: var(--s-4);
  text-align: left;
  border-top: 1px solid var(--hairline);
  transition: background-color var(--t-fast) var(--ease-out-soft);
}

.rows > li:first-child .row {
  border-top: 0;
}

.row:hover {
  background: var(--surface-raised);
}

.row:active {
  background: var(--surface-sunken);
}

.row:focus-visible {
  outline-offset: -2px;
}

.c {
  min-width: 0;
}

/* The date leads each row on a phone; from 640px it moves into its own column. */
.c.date {
  grid-area: date;
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
  margin-bottom: -0.25rem;
}

.d {
  font: var(--t-label-sm);
  font-weight: 600;
  color: var(--ink-2);
  white-space: nowrap;
}

.who {
  grid-area: who;
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
}

.kl {
  font: var(--t-label);
  font-weight: 600;
  letter-spacing: var(--track-label);
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kt {
  font: var(--t-body-sm);
  color: var(--ink-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.kb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
  margin-top: 0.1875rem;
}

.npwp {
  min-width: 0;
  overflow-wrap: anywhere;
  font: var(--t-caption);
  color: var(--ink-3);
  letter-spacing: 0.01em;
}

.amt {
  grid-area: amt;
  font: var(--t-figure-sm);
  letter-spacing: -0.015em;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.cat {
  grid-area: cat;
}

.src {
  grid-area: src;
  justify-self: end;
}

.menunggu-tag {
  font: var(--t-caption);
  letter-spacing: var(--track-caption);
  text-transform: uppercase;
  color: var(--cat-ask-ink);
  font-weight: 600;
  white-space: nowrap;
}

.go {
  grid-area: go;
  justify-self: end;
  color: var(--ink-3);
}

.empty {
  padding: var(--s-10) var(--s-5);
  text-align: center;
  color: var(--ink-3);
  font: var(--t-body);
}

/* A row that is waiting on an answer says so before anything else, with a rail
   rather than a colour change alone. */
.flagged .row:has(.t-ask) {
  box-shadow: inset 3px 0 0 var(--cat-ask-ink);
}

@container (max-width: 35rem) {
  .rows {
    gap: var(--s-3);
  }

  .rows .row {
    border: 1px solid var(--hairline-strong);
    border-radius: var(--r-lg);
    background: var(--surface);
  }

  .rows .row:hover {
    background: var(--surface-raised);
  }
}

@media (max-width: 600px) {
  .ledger:has(.row) {
    border: 0;
    background: transparent;
  }
}

@container (min-width: 35.001rem) {
  .row {
    grid-template-areas:
      "date who amt"
      "date cat src";
    grid-template-columns: 4.25rem minmax(0, 1fr) auto;
    row-gap: var(--s-3);
  }

  .c.date {
    flex-direction: column;
    align-self: start;
    gap: 0.0625rem;
    padding-top: 0.125rem;
    margin-bottom: 0;
  }

  .who {
    align-self: start;
  }

  .amt {
    align-self: start;
    text-align: right;
  }

  .cat {
    align-self: start;
    justify-self: start;
  }

  .src {
    align-self: center;
    justify-self: end;
  }

  .go {
    display: none;
  }
}

/* ---- Desktop: the ledger proper ------------------------------------------- */
@container (min-width: 46rem) {
  .head {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr) 9rem 10.5rem 6.5rem 1.5rem;
    gap: var(--s-4);
    padding: var(--s-3) var(--s-5);
    background: var(--surface-sunken);
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    border-bottom: 1px solid var(--hairline);
    font: var(--t-caption);
    font-weight: 600;
    letter-spacing: var(--track-caption);
    text-transform: uppercase;
    color: var(--ink-3);
  }

  .head .num {
    text-align: right;
  }

  .row {
    grid-template-areas: "date who amt cat src go";
    grid-template-columns: 5.5rem minmax(0, 1fr) 9rem 10.5rem 6.5rem 1.5rem;
    gap: var(--s-4);
    align-items: center;
    padding: var(--s-3) var(--s-5);
    min-height: 3.5rem;
  }

  .c.date {
    display: flex;
    flex-direction: row;
    align-items: baseline;
    gap: 0.375rem;
  }

  .cat,
  .src {
    align-self: center;
  }

  .src {
    justify-self: start;
  }

  .go {
    display: block;
    justify-self: end;
  }

  .kt {
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }
}
</style>
