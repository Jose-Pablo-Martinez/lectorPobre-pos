<script setup lang="ts">
/**
 * @file PartnersView.vue
 * @description Vista principal adaptativa del módulo Puntos de Venta de Terceros (`/partners`):
 * pestañas `Aliados | Reporte cronológico`, diseño apilado en móvil y *Split View* en tableta/escritorio,
 * saldo vivo en consignación, compra en firme (`pending` → `paid`) y comprobantes PDF (`REM-`/`LIQ-`).
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06, RC-01, RC-02, RC-03
 */
import { FileDown, Handshake, Plus, Search } from '@lucide/vue';
import { computed, onMounted, ref, useId } from 'vue';
import type { PartnerLocation, PaymentMethodCode } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { hasAppServices } from '@/platform/appServices';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CloseButton from '@/shared/components/CloseButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { formatLocalDateTime } from '@/shared/utils/formatDate';
import { formatBpsPercent, formatMoney } from '@/shared/utils/formatMoney';
import PartnerConsignmentBalanceCard from '../components/PartnerConsignmentBalanceCard.vue';
import PartnerDispatchSheet, {
  type PartnerDispatchMode,
} from '../components/PartnerDispatchSheet.vue';
import PartnerFormSheet from '../components/PartnerFormSheet.vue';
import PartnerSettlementSheet from '../components/PartnerSettlementSheet.vue';
import PartnersChronologicalReport from '../components/PartnersChronologicalReport.vue';
import { usePartnersStore } from '../store/partnersStore';
import { PARTNER_MODEL_LABELS, canPartnerUseConsignment } from '../utils/partnerFormatters';
import type { SavePartnerRequest } from '../utils/partnerFormValidation';

type PartnersTab = 'partners' | 'report';

const partnersStore = usePartnersStore();
const searchInputId = useId();

const activeTab = ref<PartnersTab>('partners');
const searchQuery = ref('');
const formOpen = ref(false);
const editingPartner = ref<PartnerLocation | null>(null);
const dispatchOpen = ref(false);
const dispatchMode = ref<PartnerDispatchMode>('consignment_out');
const settlementOpen = ref(false);
const quickNoteDetail = ref<InventoryNotePdfDetail | null>(null);

const filteredPartners = computed(() => {
  const needle = searchQuery.value.trim().toLowerCase();
  if (needle.length === 0) {
    return partnersStore.partners;
  }
  return partnersStore.partners.filter(
    (partner) =>
      partner.name.toLowerCase().includes(needle) ||
      (partner.contactName?.toLowerCase().includes(needle) ?? false),
  );
});

const selectedPendingNotes = computed(() =>
  partnersStore.selectedPartnerId
    ? (partnersStore.pendingWholesaleNotesByPartnerId[partnersStore.selectedPartnerId] ?? [])
    : [],
);

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await partnersStore.loadWorkspace(false);
});

function openCreatePartner(): void {
  editingPartner.value = null;
  formOpen.value = true;
}

function openEditPartner(partner: PartnerLocation): void {
  editingPartner.value = partner;
  formOpen.value = true;
}

function closePartnerForm(): void {
  formOpen.value = false;
  editingPartner.value = null;
}

async function handleSavePartner(request: SavePartnerRequest): Promise<void> {
  const saved = await partnersStore.savePartner(request);
  if (saved) {
    closePartnerForm();
  }
}

function openDispatch(mode: PartnerDispatchMode): void {
  dispatchMode.value = mode;
  dispatchOpen.value = true;
}

async function handleMarkPaid(noteId: string, paymentMethodCode: PaymentMethodCode): Promise<void> {
  await partnersStore.markWholesalePaid(noteId, paymentMethodCode);
}

async function openQuickNoteDetail(noteId: string): Promise<void> {
  quickNoteDetail.value = await partnersStore.loadPartnerNoteDetail(noteId);
}

async function handleShowInactiveChange(showInactive: boolean): Promise<void> {
  await partnersStore.loadWorkspace(showInactive);
}
</script>

<template>
  <div class="flex flex-col gap-4 pb-6">
    <header class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="min-w-0">
        <h2 class="truncate font-display text-lg font-bold text-ink">Aliados</h2>
        <p class="truncate text-xs text-ink-muted">
          Consignación, compra en firme y liquidaciones
        </p>
      </div>

      <TouchButton
        v-if="activeTab === 'partners'"
        variant="primary"
        class="w-full sm:w-auto"
        @click="openCreatePartner"
      >
        <Plus class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Nuevo aliado</span>
      </TouchButton>
    </header>

    <div
      role="tablist"
      aria-label="Secciones de aliados"
      class="grid grid-cols-2 gap-2 rounded-xl border border-border-subtle/50 bg-surface-elevated p-1.5"
    >
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'partners'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'partners'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'partners'"
      >
        Aliados
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'report'"
        class="min-h-touch rounded-lg px-3 text-sm font-bold transition-colors duration-150 ease-pos"
        :class="
          activeTab === 'report'
            ? 'bg-brand-primary text-brand-primary-ink'
            : 'text-ink-muted hover:bg-surface-input hover:text-ink'
        "
        @click="activeTab = 'report'"
      >
        Reporte cronológico
      </button>
    </div>

    <template v-if="activeTab === 'partners'">
      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <aside aria-label="Lista de aliados comerciales" class="flex flex-col gap-3 lg:col-span-5">
          <div class="flex flex-col gap-2.5 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-3">
            <div class="relative flex items-center">
              <label :for="searchInputId" class="sr-only">Buscar aliado</label>
              <Search
                class="pointer-events-none absolute left-3 h-5 w-5 text-ink-muted"
                aria-hidden="true"
              />
              <input
                :id="searchInputId"
                v-model="searchQuery"
                type="search"
                placeholder="Buscar aliado"
                class="min-h-touch w-full rounded-lg border border-border-subtle/70 bg-surface-input pl-10 pr-12 text-sm text-ink placeholder:text-ink-muted focus:border-brand-primary focus:outline-none"
              />
              <CloseButton
                v-if="searchQuery.length > 0"
                label="Limpiar búsqueda"
                icon-size="sm"
                class="absolute right-0"
                @click="searchQuery = ''"
              />
            </div>

            <TouchSwitch
              :model-value="partnersStore.includeInactive"
              label="Mostrar inactivos"
              @update:model-value="handleShowInactiveChange"
            />
          </div>

          <p v-if="partnersStore.loading" class="py-6 text-center text-sm text-ink-muted">
            Cargando aliados...
          </p>

          <div
            v-else-if="filteredPartners.length === 0"
            class="flex flex-col items-center gap-2 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-6 text-center"
          >
            <Handshake class="h-8 w-8 text-ink-muted" aria-hidden="true" />
            <p class="text-sm font-semibold text-ink">
              {{
                partnersStore.partners.length === 0
                  ? 'Sin aliados registrados'
                  : 'Sin aliados que coincidan con la búsqueda'
              }}
            </p>
          </div>

          <ul v-else class="flex flex-col gap-2.5" aria-label="Aliados disponibles">
            <li v-for="partner in filteredPartners" :key="partner.id">
              <button
                type="button"
                :aria-pressed="partnersStore.selectedPartnerId === partner.id"
                class="flex min-h-touch w-full flex-col gap-2 rounded-2xl border p-3.5 text-left transition-colors duration-150 ease-pos"
                :class="[
                  partnersStore.selectedPartnerId === partner.id
                    ? 'border-2 border-brand-primary bg-brand-primary/10'
                    : 'border-border-subtle/50 bg-surface-elevated hover:border-brand-primary/60',
                  partner.isActive ? '' : 'opacity-75',
                ]"
                @click="partnersStore.selectPartner(partner.id)"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="truncate font-display text-base font-bold text-ink">
                      {{ partner.name }}
                    </p>
                    <p class="text-xs text-ink-muted">
                      {{ PARTNER_MODEL_LABELS[partner.businessModel] }}
                      <span v-if="canPartnerUseConsignment(partner.businessModel)" class="tabular-nums">
                        · {{ formatBpsPercent(partner.defaultCommissionBps) }}
                      </span>
                    </p>
                  </div>
                  <span
                    v-if="!partner.isActive"
                    class="shrink-0 rounded bg-surface-input px-2 py-0.5 text-[11px] font-semibold text-ink-muted"
                  >
                    Inactivo
                  </span>
                </div>

                <div class="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
                  <span
                    v-if="canPartnerUseConsignment(partner.businessModel)"
                    class="rounded-md bg-brand-primary/15 px-2 py-0.5 text-brand-primary"
                  >
                    {{ partnersStore.consignmentTotalsByPartnerId[partner.id] ?? 0 }} en consignación
                  </span>
                  <span
                    v-if="(partnersStore.pendingWholesaleNotesByPartnerId[partner.id]?.length ?? 0) > 0"
                    class="rounded-md bg-status-warn/15 px-2 py-0.5 text-status-warn"
                  >
                    {{ partnersStore.pendingWholesaleNotesByPartnerId[partner.id]?.length }} por cobrar
                  </span>
                </div>
              </button>
            </li>
          </ul>
        </aside>

        <div class="lg:col-span-7">
          <PartnerConsignmentBalanceCard
            v-if="partnersStore.selectedPartner"
            :partner="partnersStore.selectedPartner"
            :balances="partnersStore.selectedBalances"
            :pending-wholesale-notes="selectedPendingNotes"
            :variant-info-by-id="partnersStore.variantInfoById"
            :saving="partnersStore.saving"
            @edit="openEditPartner"
            @dispatch-consignment="openDispatch('consignment_out')"
            @dispatch-wholesale="openDispatch('wholesale_out')"
            @return-consignment="openDispatch('consignment_return')"
            @settle="settlementOpen = true"
            @mark-paid="handleMarkPaid"
            @view-note="openQuickNoteDetail"
          />
          <div
            v-else
            class="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border-subtle/60 bg-surface-elevated p-8 text-center text-sm text-ink-muted"
          >
            <p>Sin aliado seleccionado</p>
          </div>
        </div>
      </div>
    </template>

    <PartnersChronologicalReport
      v-else
      :notes="partnersStore.allNotes"
      :settlements="partnersStore.allSettlements"
      :partners="partnersStore.partners"
      :load-note-detail="partnersStore.loadPartnerNoteDetail"
      :load-settlement-detail="partnersStore.loadPartnerSettlementDetail"
      :share-note-pdf="partnersStore.sharePartnerNotePdf"
      :share-settlement-pdf="partnersStore.sharePartnerSettlementPdf"
    />

    <PartnerFormSheet
      :open="formOpen"
      :partner="editingPartner"
      :saving="partnersStore.saving"
      @close="closePartnerForm"
      @save="handleSavePartner"
    />

    <PartnerDispatchSheet
      :open="dispatchOpen"
      :mode="dispatchMode"
      :partner="partnersStore.selectedPartner"
      :products="partnersStore.catalogProducts"
      :categories="partnersStore.categories"
      :subcategories="partnersStore.subcategories"
      :balances="partnersStore.selectedBalances"
      :variant-info-by-id="partnersStore.variantInfoById"
      :default-low-stock-threshold="partnersStore.defaultLowStockThreshold"
      :saving="partnersStore.saving"
      :on-dispatch="partnersStore.createDispatchNote"
      :on-return="partnersStore.createReturnNote"
      :on-share-pdf="partnersStore.sharePartnerNotePdf"
      @close="dispatchOpen = false"
    />

    <PartnerSettlementSheet
      :open="settlementOpen"
      :partner="partnersStore.selectedPartner"
      :balances="partnersStore.selectedBalances"
      :variant-info-by-id="partnersStore.variantInfoById"
      :saving="partnersStore.saving"
      :on-settle="partnersStore.settleConsignment"
      :on-share-pdf="partnersStore.sharePartnerSettlementPdf"
      @close="settlementOpen = false"
    />

    <BottomSheet
      :open="quickNoteDetail !== null"
      :title="quickNoteDetail ? `Nota ${quickNoteDetail.note.folio}` : 'Detalle de nota'"
      :description="quickNoteDetail ? formatLocalDateTime(quickNoteDetail.note.createdAt) : undefined"
      placement="center"
      max-width="md"
      @close="quickNoteDetail = null"
    >
      <div v-if="quickNoteDetail" class="flex flex-col gap-3">
        <ul class="flex flex-col gap-2">
          <li
            v-for="item in quickNoteDetail.items"
            :key="item.id"
            class="flex items-center justify-between gap-2 rounded-xl border border-border-subtle/40 bg-surface-input/60 p-2.5 text-sm"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-ink">{{ item.productNameSnapshot }}</p>
              <p class="truncate text-xs text-ink-muted">{{ item.variantLabelSnapshot }}</p>
            </div>
            <span class="shrink-0 font-bold tabular-nums text-ink">
              {{ item.quantity }} × {{ formatMoney(item.unitPriceCentsSnapshot) }} MXN
            </span>
          </li>
        </ul>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <TouchButton variant="secondary" @click="quickNoteDetail = null">Cerrar</TouchButton>
          <TouchButton variant="primary" @click="partnersStore.sharePartnerNotePdf(quickNoteDetail)">
            <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Compartir PDF</span>
          </TouchButton>
        </div>
      </div>
    </BottomSheet>
  </div>
</template>
