<script setup lang="ts">
/**
 * @file DemoDiagnosticsCard.vue
 * @description Tarjeta plegable de **Modo Demo** (`lectorpobre_demo.db` aislado, `RC-07`), métricas
 * locales de diagnóstico sin telemetría externa (`RNF-01`) y limpieza de caché temporal (`RNF-03`).
 * @satisfies RF-26, RNF-01, RNF-03, RC-07, RC-01, RC-02
 */
import { Trash2 } from '@lucide/vue';
import { computed, useId } from 'vue';
import type { LocalDiagnosticsCounts } from '@/database/repositories/settingsRepository';
import type { DatabaseMode } from '@/platform';
import TouchButton from '@/shared/components/TouchButton.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import SettingsAccordionCard from './SettingsAccordionCard.vue';

interface Props {
  readonly dbMode: DatabaseMode;
  readonly forceDemoMode?: boolean;
  readonly schemaVersion: number;
  readonly diagnostics: LocalDiagnosticsCounts;
  readonly saving?: boolean;
}

const {
  dbMode,
  forceDemoMode = false,
  schemaVersion,
  diagnostics,
  saving = false,
} = defineProps<Props>();
const expanded = defineModel<boolean>('expanded', { default: false });

const emit = defineEmits<{
  'toggle-demo': [enabled: boolean];
  'clear-temp': [];
}>();

const demoSwitchId = useId();
const cardSummary = computed(
  () => `Base: ${dbMode === 'demo' ? 'Demo' : 'Prod'} · ${diagnostics.productsCount} prod.`,
);
</script>

<template>
  <SettingsAccordionCard
    v-model="expanded"
    aria-label="Modo Demo y diagnóstico local"
    title="Modo Demo y diagnóstico"
    subtitle="El Modo Demo usa una base de datos independiente sin alterar los datos reales."
    :summary="cardSummary"
  >
    <div class="flex flex-col gap-1.5">
      <TouchSwitch
        :id="demoSwitchId"
        :model-value="forceDemoMode || dbMode === 'demo'"
        :disabled="forceDemoMode || saving"
        label="Activar Modo Demo"
        @update:model-value="emit('toggle-demo', $event)"
      />
      <p v-if="forceDemoMode" class="text-[11px] font-medium text-ink-muted">
        Forzado por configuración de entorno.
      </p>
    </div>

    <dl class="grid grid-cols-2 gap-2 border-t border-border-subtle/35 pt-3 text-xs sm:grid-cols-3">
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Productos</dt>
        <dd class="font-display text-base font-bold tabular-nums text-ink">
          {{ diagnostics.productsCount }}
        </dd>
      </div>
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Variantes</dt>
        <dd class="font-display text-base font-bold tabular-nums text-ink">
          {{ diagnostics.variantsCount }}
        </dd>
      </div>
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Borradores</dt>
        <dd class="font-display text-base font-bold tabular-nums text-ink">
          {{ diagnostics.activeTicketsCount }}
        </dd>
      </div>
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Cortes archiv.</dt>
        <dd class="font-display text-base font-bold tabular-nums text-ink">
          {{ diagnostics.archivedSessionsCount }}
        </dd>
      </div>
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Esquema BD</dt>
        <dd class="font-display text-base font-bold tabular-nums text-ink">
          v{{ schemaVersion }}
        </dd>
      </div>
      <div class="rounded-xl border border-border-subtle/45 bg-surface-input/55 px-3 py-2">
        <dt class="text-ink-muted">Base activa</dt>
        <dd class="font-display text-base font-bold text-ink">
          {{ dbMode === 'demo' ? 'Demo' : 'Prod' }}
        </dd>
      </div>
    </dl>

    <TouchButton
      variant="secondary"
      full-width
      :disabled="saving"
      @click="emit('clear-temp')"
    >
      <Trash2 class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Limpiar temporales</span>
    </TouchButton>
  </SettingsAccordionCard>
</template>
