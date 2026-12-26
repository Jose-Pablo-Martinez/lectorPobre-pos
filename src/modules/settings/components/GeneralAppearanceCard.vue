<script setup lang="ts">
/**
 * @file GeneralAppearanceCard.vue
 * @description Tarjeta plegable de configuración general (umbral global de existencias bajas) y
 * selector táctil de apariencia (**Claro** predeterminado | **Oscuro** | **Sistema**) vía `useTheme`.
 * Reporta campos con cambios sin guardar (`dirty-change`) para la guarda de navegación de Ajustes.
 * @satisfies RF-26, RC-01, RC-02
 */
import { BookOpen, Monitor, Moon, Sun } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import HelpTipButton from '@/shared/components/HelpTipButton.vue';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { useTransientFormError } from '@/shared/composables/useTransientFormError';
import type { ThemePreference } from '@/shared/composables/useTheme';
import { LOW_STOCK_THRESHOLD_MAX_LENGTH } from '@/shared/utils/inputLimits';
import { UI_VALIDATION_MESSAGES } from '@/shared/utils/validationMessages';
import { validateLowStockInput } from '../utils/settingsValidation';
import SettingsAccordionCard from './SettingsAccordionCard.vue';

const THEME_LABELS: Readonly<Record<ThemePreference, string>> = {
  light: 'Claro',
  dark: 'Oscuro',
  system: 'Sistema',
};

interface Props {
  readonly lowStockThreshold: number;
  readonly themePreference: ThemePreference;
  readonly autoShowGuide?: boolean;
  readonly saving?: boolean;
  readonly highlightUnsaved?: boolean;
}

const {
  lowStockThreshold,
  themePreference,
  autoShowGuide = true,
  saving = false,
  highlightUnsaved = false,
} = defineProps<Props>();

const expanded = defineModel<boolean>('expanded', { default: true });

const emit = defineEmits<{
  'save-threshold': [value: number];
  'change-theme': [pref: ThemePreference];
  'open-guide': [];
  'toggle-auto-show-guide': [enabled: boolean];
  'dirty-change': [fields: readonly string[]];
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

const isThresholdDirty = computed(() => thresholdRaw.value.trim() !== String(lowStockThreshold));
const showUnsavedThreshold = computed(() => highlightUnsaved && isThresholdDirty.value);

watch(
  isThresholdDirty,
  (dirty) => {
    emit('dirty-change', dirty ? ['threshold'] : []);
  },
  { immediate: true },
);

const cardSummary = computed(
  () => `${THEME_LABELS[themePreference]} · Mínimo ${lowStockThreshold} pzas`,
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
  <SettingsAccordionCard
    v-model="expanded"
    aria-label="Apariencia y umbral de inventario"
    title="General y apariencia"
    subtitle="Tema visual global y umbral predeterminado para señalar existencias bajas."
    :summary="cardSummary"
    :dirty="isThresholdDirty"
  >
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

    <form
      class="flex flex-col gap-2 border-t border-border-subtle/35 pt-3"
      @submit.prevent="handleSave"
    >
      <div class="flex items-center gap-1.5">
        <label :for="inputId" class="text-xs font-semibold text-ink">
          Umbral global de existencias bajas (piezas)
        </label>
        <HelpTipButton
          title="Umbral global de existencias bajas"
          description="Aplica a todas las variantes que no tengan un mínimo personalizado en Inventario."
        />
      </div>
      <div class="flex flex-col gap-2 sm:flex-row">
        <input
          :id="inputId"
          v-model="thresholdRaw"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          :maxlength="LOW_STOCK_THRESHOLD_MAX_LENGTH"
          placeholder="3"
          :data-unsaved-field="showUnsavedThreshold ? 'true' : undefined"
          :aria-invalid="errorText ? 'true' : undefined"
          class="min-h-touch min-w-0 flex-1 rounded-lg bg-surface-input px-3 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-muted focus:outline-none"
          :class="
            errorText
              ? 'border-2 border-status-danger'
              : showUnsavedThreshold
                ? 'border-2 border-status-warn focus:border-status-warn'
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
      <p v-else-if="showUnsavedThreshold" class="text-xs font-semibold text-status-warn">
        Cambio sin guardar
      </p>
    </form>

    <div class="flex flex-col gap-2.5 border-t border-border-subtle/35 pt-3">
      <div>
        <h4 class="text-xs font-semibold text-ink">Guía rápida</h4>
        <p class="mt-0.5 text-xs text-ink-muted">
          Recorrido paso a paso por los módulos del punto de venta.
        </p>
      </div>
      <TouchSwitch
        :model-value="autoShowGuide"
        label="Mostrar guía al instalar o actualizar"
        description="Si se desactiva, no se abrirá de forma automática tras futuras actualizaciones."
        @update:model-value="emit('toggle-auto-show-guide', $event)"
      />
      <TouchButton
        type="button"
        variant="secondary"
        class="w-full sm:w-auto sm:self-start"
        @click="emit('open-guide')"
      >
        <BookOpen class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Abrir guía rápida</span>
      </TouchButton>
    </div>
  </SettingsAccordionCard>
</template>
