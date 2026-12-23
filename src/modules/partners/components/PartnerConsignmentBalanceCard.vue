<script setup lang="ts">
/**
 * @file PartnerConsignmentBalanceCard.vue
 * @description Ficha operativa del aliado seleccionado: acciones contextuales (editar, enviar,
 * devolver, liquidar), saldo vivo en consignación (`v_partner_consignment_stock`) y notas de
 * compra en firme pendientes de cobro con confirmación de método en diálogo centrado (`RC-03`).
 * @satisfies RF-29, RF-30, RNF-06, RC-01, RC-02, RC-03
 */
import { Handshake, PackageMinus, PackagePlus, ReceiptText } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import type {
  InventoryNote,
  PartnerConsignmentBalance,
  PartnerLocation,
  PaymentMethodCode,
} from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import PaginationBar from '@/shared/components/PaginationBar.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { usePagination } from '@/shared/composables/usePagination';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';
import type { PartnerVariantDisplayInfo } from '../store/partnersStore';
import {
  PARTNER_MODEL_LABELS,
  PARTNER_PAYMENT_METHOD_OPTIONS,
  canPartnerUseConsignment,
  canPartnerUseWholesale,
} from '../utils/partnerFormatters';

interface Props {
  readonly partner: PartnerLocation;
  readonly balances: readonly PartnerConsignmentBalance[];
  readonly pendingWholesaleNotes: readonly InventoryNote[];
  readonly variantInfoById: Readonly<Record<string, PartnerVariantDisplayInfo>>;
  readonly saving?: boolean;
}

const {
  partner,
  balances,
  pendingWholesaleNotes,
  variantInfoById,
  saving = false,
} = defineProps<Props>();

const emit = defineEmits<{
  edit: [partner: PartnerLocation];
  'dispatch-consignment': [];
  'dispatch-wholesale': [];
  'return-consignment': [];
  settle: [];
  'mark-paid': [noteId: string, paymentMethodCode: PaymentMethodCode];
  'view-note': [noteId: string];
}>();

const BALANCES_PAGE_SIZE = 6;
const PENDING_NOTES_PAGE_SIZE = 5;

const noteToPay = ref<InventoryNote | null>(null);
const selectedPaymentMethod = ref<PaymentMethodCode>('transfer');

const balancesPager = usePagination(() => balances, BALANCES_PAGE_SIZE);
const pendingNotesPager = usePagination(() => pendingWholesaleNotes, PENDING_NOTES_PAGE_SIZE);

watch(
  () => partner.id,
  () => {
    balancesPager.resetPage();
    pendingNotesPager.resetPage();
  },
);

const supportsConsignment = computed(() => canPartnerUseConsignment(partner.businessModel));
const supportsWholesale = computed(() => canPartnerUseWholesale(partner.businessModel));
const totalConsignmentUnits = computed(() =>
  balances.reduce((sum, row) => sum + row.currentConsignmentStock, 0),
);

function openPayDialog(note: InventoryNote): void {
  selectedPaymentMethod.value = 'transfer';
  noteToPay.value = note;
}

function confirmMarkPaid(): void {
  if (!noteToPay.value) {
    return;
  }
  const targetId = noteToPay.value.id;
  noteToPay.value = null;
  emit('mark-paid', targetId, selectedPaymentMethod.value);
}

function getVariantName(variantId: string): string {
  const info = variantInfoById[variantId];
  return info ? info.productName : 'Variante registrada';
}

function getVariantSublabel(variantId: string): string {
  const info = variantInfoById[variantId];
  if (!info) {
    return variantId;
  }
  return info.sku ? `${info.variantLabel} · ${info.sku}` : info.variantLabel;
}
</script>

<template>
  <section
    :aria-label="`Detalle de ${partner.name}`"
    class="flex flex-col gap-4 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <header class="flex flex-col gap-3 border-b border-border-subtle/35 pb-3">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span
              class="inline-flex items-center rounded-md border border-brand-primary/45 bg-brand-primary/10 px-2 py-0.5 text-[11px] font-bold text-brand-primary"
            >
              {{ PARTNER_MODEL_LABELS[partner.businessModel] }}
            </span>
            <span
              v-if="supportsConsignment"
              class="inline-flex items-center rounded-md border border-border-subtle/60 bg-surface-input px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink"
            >
              Comisión {{ formatBpsPercent(partner.defaultCommissionBps) }}
            </span>
            <span
              v-if="!partner.isActive"
              class="inline-flex items-center rounded-md border border-border-subtle/60 bg-surface-input px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
            >
              Inactivo
            </span>
          </div>

          <h3 class="mt-1 truncate font-display text-lg font-bold text-ink">
            {{ partner.name }}
          </h3>
          <p v-if="partner.contactName || partner.contactPhone" class="text-xs text-ink-muted">
            {{ [partner.contactName, partner.contactPhone].filter(Boolean).join(' · ') }}
          </p>
          <p v-if="partner.address" class="text-xs text-ink-muted">{{ partner.address }}</p>
          <p v-if="partner.notes" class="mt-1 text-xs leading-snug text-ink-muted">
            {{ partner.notes }}
          </p>
        </div>

        <TouchButton variant="secondary" class="shrink-0" @click="emit('edit', partner)">
          Editar
        </TouchButton>
      </div>

      <div v-if="partner.isActive" class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <TouchButton
          v-if="supportsConsignment"
          variant="primary"
          @click="emit('dispatch-consignment')"
        >
          <PackagePlus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Enviar consignación</span>
        </TouchButton>
        <TouchButton
          v-if="supportsWholesale"
          variant="secondary"
          @click="emit('dispatch-wholesale')"
        >
          <Handshake class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Confirmar compra</span>
        </TouchButton>
        <TouchButton
          v-if="supportsConsignment"
          variant="secondary"
          :disabled="totalConsignmentUnits === 0"
          @click="emit('return-consignment')"
        >
          <PackageMinus class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Devolver</span>
        </TouchButton>
        <TouchButton
          v-if="supportsConsignment"
          variant="cta"
          :disabled="totalConsignmentUnits === 0"
          @click="emit('settle')"
        >
          <ReceiptText class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Liquidar</span>
        </TouchButton>
      </div>
    </header>

    <section
      v-if="supportsConsignment || balances.length > 0"
      aria-label="Saldo en consignación"
      class="flex flex-col gap-2.5"
    >
      <div class="flex items-center justify-between gap-2">
        <h4 class="font-display text-sm font-bold text-ink">Saldo en consignación</h4>
        <span class="text-xs font-bold tabular-nums text-brand-primary">
          {{ totalConsignmentUnits }} {{ totalConsignmentUnits === 1 ? 'pieza' : 'piezas' }}
        </span>
      </div>

      <p
        v-if="balances.length === 0"
        class="rounded-xl border border-dashed border-border-subtle/60 bg-surface-input/40 px-4 py-5 text-center text-xs text-ink-muted"
      >
        Sin piezas activas en consignación
      </p>

      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="row in balancesPager.paginatedItems.value"
          :key="row.variantId"
          class="flex items-center gap-3 rounded-xl border border-border-subtle/45 bg-surface-input/60 p-3"
        >
          <CachedThumbnail
            :src="variantInfoById[row.variantId]?.imagePath ?? null"
            :alt="getVariantName(row.variantId)"
            size="sm"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold text-ink">{{ getVariantName(row.variantId) }}</p>
            <p class="truncate text-xs tabular-nums text-ink-muted">
              {{ getVariantSublabel(row.variantId) }}
            </p>
            <p class="mt-0.5 text-[11px] tabular-nums text-ink-muted">
              Env: {{ row.shippedQty }} · Dev: {{ row.returnedQty }} · Liq: {{ row.settledQty }}
              <span v-if="variantInfoById[row.variantId]">
                · {{ formatMoney(variantInfoById[row.variantId]!.priceCents) }} MXN
              </span>
            </p>
          </div>
          <span
            class="shrink-0 rounded-lg border border-brand-primary/40 bg-brand-primary/10 px-2.5 py-1 text-sm font-bold tabular-nums text-brand-primary"
          >
            {{ row.currentConsignmentStock }}
          </span>
        </li>
      </ul>

      <PaginationBar
        :current-page="balancesPager.currentPage.value"
        :total-pages="balancesPager.totalPages.value"
        @update:current-page="balancesPager.currentPage.value = $event"
      />
    </section>

    <section
      v-if="supportsWholesale || pendingWholesaleNotes.length > 0"
      aria-label="Confirmar compra pendientes"
      class="flex flex-col gap-2.5 border-t border-border-subtle/35 pt-3"
    >
      <div class="flex items-center justify-between gap-2">
        <h4 class="font-display text-sm font-bold text-ink">Confirmar compra — por cobrar</h4>
        <span class="text-xs font-bold tabular-nums text-status-warn">
          {{ pendingWholesaleNotes.length }}
        </span>
      </div>

      <p
        v-if="pendingWholesaleNotes.length === 0"
        class="rounded-xl border border-dashed border-border-subtle/60 bg-surface-input/40 px-4 py-4 text-center text-xs text-ink-muted"
      >
        Sin notas pendientes de cobro
      </p>

      <ul v-else class="flex flex-col gap-2">
        <li
          v-for="note in pendingNotesPager.paginatedItems.value"
          :key="note.id"
          class="flex flex-col gap-2.5 rounded-xl border border-status-warn/40 bg-status-warn/10 p-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0">
            <p class="font-display text-sm font-bold tabular-nums text-ink">{{ note.folio }}</p>
            <p class="text-xs tabular-nums text-ink-muted">
              {{ formatLocalDateTime(note.createdAt) }}
            </p>
            <p v-if="note.notes" class="truncate text-xs text-ink-muted">{{ note.notes }}</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <TouchButton variant="secondary" @click="emit('view-note', note.id)">
              Ver detalle
            </TouchButton>
            <TouchButton variant="primary" @click="openPayDialog(note)">
              Marcar como pagado
            </TouchButton>
          </div>
        </li>
      </ul>

      <PaginationBar
        :current-page="pendingNotesPager.currentPage.value"
        :total-pages="pendingNotesPager.totalPages.value"
        @update:current-page="pendingNotesPager.currentPage.value = $event"
      />
    </section>

    <BottomSheet
      :open="noteToPay !== null"
      :title="noteToPay ? `Cobrar ${noteToPay.folio}` : 'Confirmar cobro'"
      placement="center"
      max-width="sm"
      @close="noteToPay = null"
    >
      <div class="flex flex-col gap-4">
        <TouchSelect
          :model-value="selectedPaymentMethod"
          :options="PARTNER_PAYMENT_METHOD_OPTIONS"
          label="Método de cobro recibido"
          :searchable="false"
          @update:model-value="selectedPaymentMethod = $event as PaymentMethodCode"
        />
        <div class="grid grid-cols-2 gap-2.5">
          <TouchButton variant="secondary" @click="noteToPay = null">Cancelar</TouchButton>
          <TouchButton variant="primary" :loading="saving" @click="confirmMarkPaid">
            Confirmar cobro
          </TouchButton>
        </div>
      </div>
    </BottomSheet>
  </section>
</template>
