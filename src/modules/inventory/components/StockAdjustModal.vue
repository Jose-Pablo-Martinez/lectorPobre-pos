<script setup lang="ts">
/**
 * @file StockAdjustModal.vue
 * @description Diálogo compacto centrado para sumar (`restock`) o descontar (`manual_adjust`)
 * piezas con 1 sola fila de botones icono verde `+` / rojo `-`, vista previa en vivo
 * (`actual → resultante`), validación contra stock negativo y motivo obligatorio con error inline.
 * @satisfies RF-02, RNF-06, RC-01, RC-02
 */
import { Minus, Plus } from '@lucide/vue';
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { ProductVariant, ProductWithVariants, StockAdjustInput } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import CharCounter from '@/shared/components/CharCounter.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { STOCK_INPUT_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { showToast } from '@/shared/composables/useToast';
import {
  STOCK_REASON_MAX_LENGTH,
  parseNonNegativeInteger,
} from '../utils/productFormHelpers';
import { validateStockAdjustForm } from '../utils/productFormValidation';

const VALIDATION_AUTODISMISS_MS = 4500;

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly variant: ProductVariant | null;
  readonly saving?: boolean;
}

const { open, product, variant, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  submit: [input: StockAdjustInput];
}>();

const qtyId = useId();
const reasonId = useId();
const direction = ref<'add' | 'subtract'>('add');
const quantityRaw = ref('1');
const reason = ref('');
const invalidFields = ref<ReadonlySet<string>>(new Set());
const fieldErrors = ref<Readonly<Record<string, string>>>({});
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const currentStock = computed(() => variant?.stock ?? 0);

const projectedStock = computed(() => {
  const parsed = parseNonNegativeInteger(quantityRaw.value);
  if (parsed === null || parsed === 0) {
    return null;
  }
  const delta = direction.value === 'add' ? parsed : -parsed;
  return currentStock.value + delta;
});

function clearErrorTimer(): void {
  if (errorTimer !== null) {
    clearTimeout(errorTimer);
    errorTimer = null;
  }
}

function clearError(): void {
  clearErrorTimer();
  invalidFields.value = new Set();
  fieldErrors.value = {};
}

function setTransientError(
  message: string,
  fields: ReadonlySet<string>,
  errors: Readonly<Record<string, string>>,
): void {
  clearErrorTimer();
  invalidFields.value = fields;
  fieldErrors.value = errors;
  showToast(message, 'error');
  errorTimer = setTimeout(clearError, VALIDATION_AUTODISMISS_MS);
}

watch(
  () => [open, variant?.id] as const,
  ([isOpen]) => {
    if (!isOpen) {
      clearError();
      return;
    }
    direction.value = 'add';
    quantityRaw.value = '1';
    reason.value = '';
    clearError();
  },
);

onBeforeUnmount(clearErrorTimer);

function handleSubmit(): void {
  if (!variant) {
    return;
  }
  const result = validateStockAdjustForm({
    direction: direction.value,
    quantityRaw: quantityRaw.value,
    reason: reason.value,
    currentStock: currentStock.value,
  });
  if (!result.valid) {
    setTransientError(result.message, result.invalidFields, result.fieldErrors);
    return;
  }
  emit('submit', {
    variantId: variant.id,
    quantityDelta: result.signedDelta,
    movementType: result.movementType,
    reason: result.cleanReason,
  });
}

function fieldBorderClass(key: string): string {
  return invalidFields.value.has(key)
    ? 'border-2 border-status-danger focus:border-status-danger'
    : 'border border-border-subtle/70 focus:border-brand-primary';
}
</script>

<template>
  <BottomSheet
    :open="open"
    title="Modificar piezas"
    :description="product && variant ? `${product.name} · ${variant.label}` : undefined"
    placement="center"
    max-width="md"
    @close="emit('close')"
  >
    <form class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <fieldset aria-label="Tipo de movimiento" class="grid grid-cols-2 gap-2.5 border-0 p-0">
        <button
          type="button"
          aria-label="Sumar piezas"
          title="Sumar piezas"
          :aria-pressed="direction === 'add'"
          class="inline-flex min-h-touch items-center justify-center rounded-lg border-2 transition-colors duration-150 ease-pos"
          :class="
            direction === 'add'
              ? 'border-status-ok bg-status-ok/15 text-status-ok'
              : 'border-border-subtle/60 bg-surface-input text-ink-muted hover:border-status-ok/60 hover:text-status-ok'
          "
          @click="direction = 'add'; clearError()"
        >
          <Plus class="h-6 w-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Descontar piezas"
          title="Descontar piezas"
          :aria-pressed="direction === 'subtract'"
          class="inline-flex min-h-touch items-center justify-center rounded-lg border-2 transition-colors duration-150 ease-pos"
          :class="
            direction === 'subtract'
              ? 'border-status-danger bg-status-danger/15 text-status-danger'
              : 'border-border-subtle/60 bg-surface-input text-ink-muted hover:border-status-danger/60 hover:text-status-danger'
          "
          @click="direction = 'subtract'; clearError()"
        >
          <Minus class="h-6 w-6" aria-hidden="true" />
        </button>
      </fieldset>

      <div class="flex flex-col gap-1">
        <label :for="qtyId" class="text-xs font-semibold text-ink">Cantidad de piezas</label>
        <input
          :id="qtyId"
          v-model="quantityRaw"
          type="text"
          inputmode="numeric"
          :maxlength="STOCK_INPUT_MAX_LENGTH"
          placeholder="1"
          :aria-invalid="invalidFields.has('quantity') ? 'true' : undefined"
          class="min-h-touch w-full rounded-lg bg-surface-input px-3 text-base font-bold tabular-nums text-ink focus:outline-none"
          :class="fieldBorderClass('quantity')"
          @input="clearError"
        />
        <p v-if="fieldErrors.quantity" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.quantity }}
        </p>
      </div>

      <output
        class="flex items-center justify-between rounded-xl border border-border-subtle/50 bg-surface-input px-3 py-2.5 text-sm"
      >
        <span class="text-ink-muted">Resultado estimado</span>
        <span
          class="font-bold tabular-nums"
          :class="projectedStock !== null && projectedStock < 0 ? 'text-status-danger' : 'text-ink'"
        >
          {{ currentStock }} → {{ projectedStock === null ? '—' : projectedStock }}
        </span>
      </output>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <label :for="reasonId" class="font-semibold text-ink">Motivo del movimiento</label>
          <CharCounter :current="reason.length" :max="STOCK_REASON_MAX_LENGTH" />
        </div>
        <textarea
          :id="reasonId"
          v-model="reason"
          rows="2"
          :maxlength="STOCK_REASON_MAX_LENGTH"
          placeholder="Ej. Reposición de taller o conteo físico"
          :aria-invalid="invalidFields.has('reason') ? 'true' : undefined"
          class="w-full rounded-lg bg-surface-input p-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          :class="fieldBorderClass('reason')"
          @input="clearError"
        />
        <p v-if="fieldErrors.reason" role="alert" class="text-xs font-medium text-status-danger">
          {{ fieldErrors.reason }}
        </p>
      </div>

      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <TouchButton variant="secondary" @click="emit('close')">Cancelar</TouchButton>
        <TouchButton type="submit" variant="primary" :loading="saving">
          Aplicar ajuste
        </TouchButton>
      </div>
    </form>
  </BottomSheet>
</template>
