<script setup lang="ts">
/**
 * @file StockPdfExportModal.vue
 * @description Diálogo compacto para configurar la exportación del reporte PDF interno de
 * inventario completo (`RF-39`): alcance (*El catalogo completo activo* vs *Solo resultados filtrados*)
 * y conmutador opcional para incluir costos de producción.
 * @satisfies RF-39, RC-01, RC-02
 */
import { FileDown } from '@lucide/vue';
import { ref, watch } from 'vue';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';

export type StockPdfScopeMode = 'all_active' | 'filtered';

interface Props {
  readonly open: boolean;
  readonly activeCount: number;
  readonly filteredCount: number;
  readonly exporting?: boolean;
}

const { open, activeCount, filteredCount, exporting = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  export: [options: { readonly scopeMode: StockPdfScopeMode; readonly includeCosts: boolean }];
}>();

const scopeMode = ref<StockPdfScopeMode>('all_active');
const includeCosts = ref(false);

watch(
  () => open,
  (isOpen) => {
    if (!isOpen) {
      return;
    }
    scopeMode.value = 'all_active';
    includeCosts.value = false;
  },
);

function handleExport(): void {
  emit('export', { scopeMode: scopeMode.value, includeCosts: includeCosts.value });
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Exportar reporte PDF"
    description="Incluye productos Web y Solo POS sin afectar el archivo CSV."
    placement="center"
    max-width="sm"
    @close="emit('close')"
  >
    <form class="flex flex-col gap-4" @submit.prevent="handleExport">
      <fieldset class="flex flex-col gap-2 border-0 p-0">
        <legend class="mb-1 text-xs font-semibold text-ink">Alcance del reporte</legend>

        <label
          class="flex min-h-touch cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm"
          :class="
            scopeMode === 'all_active'
              ? 'border-brand-primary bg-brand-primary/10 text-ink'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
        >
          <input
            v-model="scopeMode"
            type="radio"
            name="stock-pdf-scope"
            value="all_active"
            class="h-4 w-4 accent-brand-primary"
          />
          <span class="flex-1 font-medium">
            Todo el catálogo activo
            <span class="ml-1 tabular-nums text-ink-muted">({{ activeCount }})</span>
          </span>
        </label>

        <label
          class="flex min-h-touch items-center gap-3 rounded-xl border p-3 text-sm"
          :class="[
            scopeMode === 'filtered'
              ? 'border-brand-primary bg-brand-primary/10 text-ink'
              : 'border-border-subtle/60 bg-surface-input text-ink',
            filteredCount === 0 ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
          ]"
        >
          <input
            v-model="scopeMode"
            type="radio"
            name="stock-pdf-scope"
            value="filtered"
            :disabled="filteredCount === 0"
            class="h-4 w-4 accent-brand-primary"
          />
          <span class="flex-1 font-medium">
            Solo resultados filtrados
            <span class="ml-1 tabular-nums text-ink-muted">({{ filteredCount }})</span>
          </span>
        </label>
      </fieldset>

      <TouchSwitch
        v-model="includeCosts"
        label="Incluir costos de producción"
        description="Opcional para consulta privada interna"
      />

      <div class="grid grid-cols-2 gap-2.5">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton
          type="submit"
          variant="primary"
          :loading="exporting"
          :disabled="scopeMode === 'all_active' ? activeCount === 0 : filteredCount === 0"
        >
          <FileDown class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Exportar PDF</span>
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
