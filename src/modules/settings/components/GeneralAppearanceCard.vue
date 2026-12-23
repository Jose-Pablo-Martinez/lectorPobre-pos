<script setup lang="ts">
/**
 * @file GeneralAppearanceCard.vue
 * @description Tarjeta de configuración general (umbral global de existencias bajas) y selector
 * táctil de apariencia (**Claro** predeterminado | **Oscuro** | **Sistema**) vía `useTheme`.
 * @satisfies RF-26, RC-01, RC-02
 */
import { Monitor, Moon, Sun } from '@lucide/vue';
import { ref, useId, watch } from 'vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import type { ThemePreference } from '@/shared/composables/useTheme';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { validateLowStockInput } from '../utils/settingsValidation';

interface Props {
  readonly lowStockThreshold: number;
  readonly themePreference: ThemePreference;
  readonly saving?: boolean;
}

const { lowStockThreshold, themePreference, saving = false } = defineProps<Props>();

const emit = defineEmits<{
  'save-threshold': [value: number];
  'change-theme': [pref: ThemePreference];
}>();

const inputId = useId();
const themeGroupName = useId();
const thresholdRaw = ref(String(lowStockThreshold));
const { errorText, clearError, showFormError } = useTransientFormError();

watch(
  () => lowStockThreshold,
  (next) => {
    thresholdRaw.value = String(next);
  },
);

const themeOptions = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
] as const;

function handleSave(): void {
  const parsed = validateLowStockInput(thresholdRaw.value);
  if (parsed === null) {
    showFormError(UI_VALIDATION_MESSAGES.invalidLowStockThreshold);
    return;
  }
  clearError();
  emit('save-threshold', parsed);
}
</script>

<template>
  <section
    aria-label="Apariencia y umbral de inventario"
    class="flex flex-col gap-4 rounded-2xl border border-border-subtle/50 bg-surface-elevated p-4 text-ink"
  >
    <div class="flex flex-col gap-1">
      <h3 class="font-display text-base font-bold text-ink">General y apariencia</h3>
      <p class="text-xs text-ink-muted">
        Tema visual global y umbral predeterminado para señalar existencias bajas.
      </p>
    </div>

    <fieldset class="flex flex-col gap-2">
      <legend class="text-xs font-semibold text-ink">Apariencia</legend>
      <div class="grid grid-cols-3 gap-2">
        <label
          v-for="option in themeOptions"
          :key="option.value"
          class="flex min-h-touch cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-bold transition-colors duration-150 ease-pos focus-within:ring-2 focus-within:ring-brand-primary focus-within:ring-offset-1 active:scale-[0.98]"
          :class="
            themePreference === option.value
              ? 'border-2 border-brand-primary bg-brand-primary/15 text-ink'
              : 'border border-border-subtle/70 bg-surface-input text-ink-muted hover:text-ink'
          "
        >
          <input
            type="radio"
            :name="themeGroupName"
            :value="option.value"
            :checked="themePreference === option.value"
            class="sr-only"
            @change="emit('change-theme', option.value)"
          />
          <component :is="option.icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{{ option.label }}</span>
        </label>
      </div>
    </fieldset>

    <form class="flex flex-col gap-2 border-t border-border-subtle/35 pt-3" @submit.prevent="handleSave">
      <label :for="inputId" class="text-xs font-semibold text-ink">
        Umbral global de existencias bajas (piezas)
      </label>
      <div class="flex flex-col gap-2 sm:flex-row">
        <input
          :id="inputId"
          v-model="thresholdRaw"
          type="text"
          inputmode="numeric"
          placeholder="3"
          :aria-invalid="errorText ? 'true' : undefined"
          class="min-h-touch min-w-0 flex-1 rounded-lg bg-surface-input px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted focus:outline-none"
          :class="
            errorText
              ? 'border-2 border-status-danger'
              : 'border border-border-subtle/70 focus:border-brand-primary'
          "
          @input="clearError"
        />
        <TouchButton type="submit" variant="primary" :loading="saving" class="w-full sm:w-auto">
          Guardar umbral
        </TouchButton>
      </div>
      <p v-if="errorText" role="alert" class="text-xs font-medium text-status-danger">
        {{ errorText }}
      </p>
    </form>
  </section>
</template>
