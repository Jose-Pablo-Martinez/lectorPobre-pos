<script setup lang="ts">
/**
 * @file InventoryNoteDetailModal.vue
 * @description Modal centrado reutilizable para consultar el detalle congelado de cualquier
 * Nota de Entrada (`ENT-`) o Remisión/Devolución/Compra en Firme (`REM-`) y compartir su PDF,
 * evitando duplicar plantillas entre `inventory/` y `partners/` (`< 1 %` CPD).
 * @satisfies RF-28, RF-29, RF-31, RNF-06, RC-01, RC-02
 */
import { FileDown } from '@lucide/vue';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';

interface Props {
  readonly detail: InventoryNotePdfDetail | null;
  readonly showPrices?: boolean;
}

const { detail, showPrices = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  'share-pdf': [detail: InventoryNotePdfDetail];
}>();
</script>

<template>
  <BottomSheet
    :open="detail !== null"
    :title="detail ? `Nota ${detail.note.folio}` : 'Detalle de nota'"
    :description="detail ? formatLocalDateTime(detail.note.createdAt) : undefined"
    placement="center"
    max-width="md"
    @close="emit('close')"
  >
    <div v-if="detail" class="flex flex-col gap-3">
      <p v-if="detail.partner" class="text-xs font-semibold text-ink">
        Aliado: {{ detail.partner.name }}
      </p>
      <p v-if="detail.note.notes" class="text-xs text-ink-muted">
        {{ detail.note.notes }}
      </p>

      <ul class="flex flex-col gap-2">
        <li
          v-for="item in detail.items"
          :key="item.id"
          class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
        >
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
            <p class="truncate text-xs text-ink-muted">
              {{ item.variantLabelSnapshot }}
              <span v-if="item.skuSnapshot" class="tabular-nums">
                · {{ item.skuSnapshot }}
              </span>
            </p>
          </div>

          <span v-if="showPrices" class="shrink-0 font-bold tabular-nums text-ink">
            {{ item.quantity }} × {{ formatMoney(item.unitPriceCentsSnapshot) }} MXN
          </span>
          <span v-else class="shrink-0 font-bold tabular-nums text-status-ok">
            +{{ item.quantity }}
          </span>
        </li>
      </ul>

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" @click="emit('close')">Cerrar</TouchButton>
        <TouchButton variant="primary" @click="emit('share-pdf', detail)">
          <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Compartir PDF</span>
        </TouchButton>
      </div>
    </div>
  </BottomSheet>
</template>
