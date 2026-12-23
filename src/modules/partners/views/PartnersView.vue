<script setup lang="ts">
/**
 * @file PartnersView.vue
 * @description Vista principal adaptativa del módulo Puntos de Venta de Terceros (`/partners`):
 * pestañas `Aliados | Reporte cronológico`, navegación **Maestro ↔ Detalle** en móvil/tableta vertical
 * (con soporte al botón físico Atrás de Android) y *Split View* permanente en `>= 1024 px`.
 * @satisfies RF-28, RF-29, RF-30, RF-31, RNF-06, RC-01, RC-02, RC-03
 */
import { ArrowLeft, Handshake, Plus, Search } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { PartnerLocation, PaymentMethodCode } from '@/core/domain';
import type { InventoryNotePdfDetail } from '@/core/services/inventoryNotePdfBuilder';
import { hasAppServices } from '@/platform/appServices';
import CloseButton from '@/shared/components/CloseButton.vue';
import InventoryNoteDetailModal from '@/shared/components/InventoryNoteDetailModal.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { registerOverlayCloser, unregisterOverlayCloser } from '@/shared/composables/useModalStack';
import { useViewportLayout } from '@/shared/composables/useViewportLayout';
import { formatBpsPercent } from '@/shared/utils/formatMoney';
import PartnerConsignmentBalanceCard from '../components/PartnerConsignmentBalanceCard.vue';
import PartnerDispatchSheet, {
  type PartnerOutboundDispatchMode,
} from '../components/PartnerDispatchSheet.vue';
import PartnerFormSheet from '../components/PartnerFormSheet.vue';
import PartnerReturnSheet from '../components/PartnerReturnSheet.vue';
import PartnerSettlementSheet from '../components/PartnerSettlementSheet.vue';
import PartnersChronologicalReport from '../components/PartnersChronologicalReport.vue';
import { usePartnersStore } from '../store/partnersStore';
import { PARTNER_MODEL_LABELS, canPartnerUseConsignment } from '../utils/partnerFormatters';
import type { SavePartnerRequest } from '../utils/partnerFormValidation';

type PartnersTab = 'partners' | 'report';

const partnersStore = usePartnersStore();
const { usesSplitView } = useViewportLayout();
const searchInputId = useId();

const activeTab = ref<PartnersTab>('partners');
const searchQuery = ref('');
const mobileDetailOpen = ref(false);
const formOpen = ref(false);
const editingPartner = ref<PartnerLocation | null>(null);
const dispatchOpen = ref(false);
const dispatchMode = ref<PartnerOutboundDispatchMode>('consignment_out');
const returnOpen = ref(false);
const settlementOpen = ref(false);
const quickNoteDetail = ref<InventoryNotePdfDetail | null>(null);
let detailOverlayId: number | null = null;

const showListPane = computed(() => usesSplitView.value || !mobileDetailOpen.value);
const showDetailPane = computed(() => usesSplitView.value || mobileDetailOpen.value);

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

function releaseDetailOverlay(): void {
  if (detailOverlayId !== null) {
    unregisterOverlayCloser(detailOverlayId);
    detailOverlayId = null;
  }
}

function closeMobileDetail(): void {
  mobileDetailOpen.value = false;
  releaseDetailOverlay();
}

watch([mobileDetailOpen, usesSplitView], ([isOpen, isSplit]) => {
  if (isSplit && isOpen) {
    closeMobileDetail();
    return;
  }
  if (isOpen && !isSplit && detailOverlayId === null) {
    detailOverlayId = registerOverlayCloser(closeMobileDetail);
    return;
  }
  if (!isOpen) {
    releaseDetailOverlay();
  }
});

watch(activeTab, (tab) => {
  if (tab !== 'partners') {
    closeMobileDetail();
  }
});

onMounted(async () => {
  if (!hasAppServices()) {
    return;
  }
  await partnersStore.loadWorkspace(false);
});

onBeforeUnmount(releaseDetailOverlay);

function handleSelectPartner(partnerId: string): void {
  partnersStore.selectPartner(partnerId);
  if (!usesSplitView.value) {
    mobileDetailOpen.value = true;
  }
}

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

function openDispatch(mode: PartnerOutboundDispatchMode): void {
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
          Consignación, confirmar compra y liquidaciones
        </p>
      </div>

      <TouchButton
        v-if="activeTab === 'partners' && showListPane"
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
      <div
        :class="
          usesSplitView
            ? 'grid grid-cols-12 items-start gap-4'
            : 'flex flex-col gap-3'
        "
      >
        <aside
          v-if="showListPane"
          aria-label="Lista de aliados comerciales"
          class="flex flex-col gap-3"
          :class="usesSplitView ? 'col-span-5' : ''"
        >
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
                @click="handleSelectPartner(partner.id)"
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

        <div
          v-if="showDetailPane"
          class="flex flex-col gap-3"
          :class="usesSplitView ? 'col-span-7' : ''"
        >
          <TouchButton
            v-if="!usesSplitView"
            variant="ghost"
            class="self-start"
            @click="closeMobileDetail"
          >
            <ArrowLeft class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Volver a aliados</span>
          </TouchButton>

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
            @return-consignment="returnOpen = true"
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
      :default-low-stock-threshold="partnersStore.defaultLowStockThreshold"
      :saving="partnersStore.saving"
      :on-dispatch="partnersStore.createDispatchNote"
      :on-share-pdf="partnersStore.sharePartnerNotePdf"
      @close="dispatchOpen = false"
    />

    <PartnerReturnSheet
      :open="returnOpen"
      :partner="partnersStore.selectedPartner"
      :balances="partnersStore.selectedBalances"
      :variant-info-by-id="partnersStore.variantInfoById"
      :saving="partnersStore.saving"
      :on-return="partnersStore.createReturnNote"
      :on-share-pdf="partnersStore.sharePartnerNotePdf"
      @close="returnOpen = false"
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

    <InventoryNoteDetailModal
      :detail="quickNoteDetail"
      :show-prices="true"
      @close="quickNoteDetail = null"
      @share-pdf="partnersStore.sharePartnerNotePdf"
    />
  </div>
</template>
