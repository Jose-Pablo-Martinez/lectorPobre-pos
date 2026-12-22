<script setup lang="ts">
/**
 * @file StockAdjustModal.vue
 * @description Diálogo compacto centrado para reposición (`restock`) o ajuste manual
 * (`manual_adjust` `+N` / `-N`) con vista previa en vivo (`actual → resultante`),
 * validación contra stock negativo y motivo obligatorio registrado en Kardex.
 * @satisfies RF-02, RNF-06, RC-01, RC-02
 */
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import type { ProductVariant, ProductWithVariants, StockAdjustInput } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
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
const mode = ref<'restock' | 'manual_adjust'>('restock');
const sign = ref<'add' | 'subtract'>('add');
const quantityRaw = ref('1');
const reason = ref('');
const errorText = ref<string | null>(null);
const invalidFields = ref<ReadonlySet<string>>(new Set());
let errorTimer: ReturnType<typeof setTimeout> | null = null;

const currentStock = computed(() => variant?.stock ?? 0);

const projectedStock = computed(() => {
  const parsed = parseNonNegativeInteger(quantityRaw.value);
  if (parsed === null || parsed === 0) {
    return null;
  }
  const delta = mode.value === 'restock' || sign.value === 'add' ? parsed : -parsed;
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
  errorText.value = null;
  invalidFields.value = new Set();
}

function setTransientError(message: string, fields: ReadonlySet<string>): void {
  clearErrorTimer();
  errorText.value = message;
  invalidFields.value = fields;
  errorTimer = setTimeout(() => {
    clearError();
  }, VALIDATION_AUTODISMISS_MS);
}

watch(
  () => [open, variant?.id] as const,
  ([isOpen]) => {
    if (!isOpen) {
      clearError();
      return;
    }
    mode.value = 'restock';
    sign.value = 'add';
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
    mode: mode.value,
    sign: sign.value,
    quantityRaw: quantityRaw.value,
    reason: reason.value,
    currentStock: currentStock.value,
  });
  if (!result.valid) {
    setTransientError(result.message, result.invalidFields);
    return;
  }
  emit('submit', {
    variantId: variant.id,
    quantityDelta: result.signedDelta,
    movementType: mode.value,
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
    title="Ajustar existencias"
    :description="product && variant ? `${product.name} · ${variant.label}` : undefined"
    placement="center"
    max-width="md"
    @close="emit('close')"
  >
    <form class="flex flex-col gap-3.5" @submit.prevent="handleSubmit">
      <div
        v-if="errorText"
        role="alert"
        class="rounded-xl border border-status-danger/50 bg-status-danger/10 px-3 py-2 text-xs font-semibold text-status-danger"
      >
        {{ errorText }}
      </div>

      <fieldset aria-label="Tipo de ajuste" class="grid grid-cols-2 gap-2 border-0 p-0">
        <button
          type="button"
          :aria-pressed="mode === 'restock'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            mode === 'restock'
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="mode = 'restock'; clearError()"
        >
          Reposición (+N)
        </button>
        <button
          type="button"
          :aria-pressed="mode === 'manual_adjust'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            mode === 'manual_adjust'
              ? 'border-brand-primary bg-brand-primary/15 text-brand-primary'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="mode = 'manual_adjust'; clearError()"
        >
          Ajuste manual
        </button>
      </fieldset>

      <fieldset
        v-if="mode === 'manual_adjust'"
        aria-label="Dirección del ajuste"
        class="grid grid-cols-2 gap-2 border-0 p-0"
      >
        <button
          type="button"
          :aria-pressed="sign === 'add'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            sign === 'add'
              ? 'border-status-ok bg-status-ok/15 text-status-ok'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="sign = 'add'; clearError()"
        >
          Sumar (+)
        </button>
        <button
          type="button"
          :aria-pressed="sign === 'subtract'"
          class="min-h-touch rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ease-pos"
          :class="
            sign === 'subtract'
              ? 'border-status-danger bg-status-danger/15 text-status-danger'
              : 'border-border-subtle/60 bg-surface-input text-ink'
          "
          @click="sign = 'subtract'; clearError()"
        >
          Descontar (-)
        </button>
      </fieldset>

      <div class="flex flex-col gap-1">
        <label :for="qtyId" class="text-xs font-semibold text-ink">Cantidad de piezas</label>
        <input
          :id="qtyId"
          v-model="quantityRaw"
          type="text"
          inputmode="numeric"
          placeholder="1"
          :aria-invalid="invalidFields.has('quantity') ? 'true' : undefined"
          class="min-h-touch w-full rounded-lg bg-surface-input px-3 text-base font-bold tabular-nums text-ink focus:outline-none"
          :class="fieldBorderClass('quantity')"
          @input="clearError"
        />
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
          <span class="tabular-nums text-ink-muted">
            {{ reason.length }} / {{ STOCK_REASON_MAX_LENGTH }}
          </span>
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
