<script setup lang="ts">
/**
 * @file DeleteProductModal.vue
 * @description Diálogo de confirmación de dos pasos con pulsación sostenida (`2 s`) para eliminar
 * productos del inventario (`RF-01`, `RC-03`). Si el producto tiene ventas o movimientos previos,
 * se desactiva automáticamente para preservar integridad histórica SQLite.
 * @satisfies RF-01, RC-01, RC-02, RC-03
 */
import type { ProductWithVariants } from '@/core/domain';
import BottomSheet from '@/shared/components/BottomSheet.vue';
import HoldConfirmButton from '@/shared/components/HoldConfirmButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';

interface Props {
  readonly open: boolean;
  readonly product: ProductWithVariants | null;
  readonly deleting?: boolean;
}

const { open, product, deleting = false } = defineProps<Props>();

const emit = defineEmits<{
  close: [];
  confirm: [];
}>();
</script>

<template>
  <BottomSheet
    :open="open && product !== null"
    title="Eliminar producto"
    placement="center"
    max-width="sm"
    @close="emit('close')"
  >
    <div v-if="product" class="flex flex-col gap-3">
      <p class="text-sm font-medium text-ink">
        ¿Desea eliminar el producto <strong class="font-bold">"{{ product.name }}"</strong>?
      </p>
      <p class="text-xs leading-relaxed text-ink-muted">
        Si no tiene ventas ni movimientos registrados se borrará de forma permanente. Si cuenta con
        historial operativo se desactivará para conservar los registros contables.
      </p>
    </div>

    <template #footer>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TouchButton variant="secondary" :disabled="deleting" @click="emit('close')">
          Cancelar
        </TouchButton>
        <HoldConfirmButton
          variant="danger"
          confirming-text="Eliminando..."
          full-width
          :loading="deleting"
          @confirm="emit('confirm')"
        >
          Eliminar producto
        </HoldConfirmButton>
      </div>
    </template>
  </BottomSheet>
</template>
