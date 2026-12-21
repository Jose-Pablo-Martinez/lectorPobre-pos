<script setup lang="ts">
/**
 * @file DateRangePicker.vue
 * @description Selector moderno de rango de fechas en diálogo centrado táctil (`<= 360 px` hasta
 * tableta): ranuras explícitas `Inicio` y `Fin` con estado activo inequívoco, nombres de día de
 * 2 letras (`Lu..Do`), hoy destacado, días pasados deshabilitados, resumen informativo puro
 * (`"5 días · 21 dic – 25 dic"`) y botón contextual en infinitivo (`"Aplicar N días"`).
 * @satisfies RF-32, RC-01, RC-02
 */
import { Calendar, ChevronLeft, ChevronRight } from '@lucide/vue';
import { computed, ref, useId, watch } from 'vue';
import {
  MONTH_NAMES_ES,
  WEEKDAY_LABELS_ES,
  buildCalendarMonthCells,
  countInclusiveDays,
  formatDateRangeSummary,
  formatShortDateEs,
  getLocalTodayIso,
  parseIsoDate,
} from '@/shared/utils/calendarDate';
import BottomSheet from './BottomSheet.vue';
import TouchButton from './TouchButton.vue';

export interface DateRangeValue {
  readonly startDate: string;
  readonly endDate: string;
}

type DateSlot = 'start' | 'end';

interface Props {
  readonly startDate: string;
  readonly endDate: string;
  readonly label?: string;
  readonly placeholder?: string;
  readonly disablePast?: boolean;
  readonly todayIso?: string;
  readonly disabled?: boolean;
}

const {
  startDate,
  endDate,
  label = 'Vigencia',
  placeholder = 'Sin fecha límite',
  disablePast = true,
  todayIso = undefined,
  disabled = false,
} = defineProps<Props>();

const emit = defineEmits<{
  'update:range': [range: DateRangeValue];
}>();

const triggerId = useId();
const open = ref(false);
const draftStart = ref('');
const draftEnd = ref('');
const activeSlot = ref<DateSlot>('start');
const viewYear = ref(new Date().getFullYear());
const viewMonth = ref(new Date().getMonth());

const effectiveTodayIso = computed(() => todayIso ?? getLocalTodayIso());

const triggerSummary = computed(
  () => formatDateRangeSummary(startDate, endDate) || placeholder,
);

const hasCommittedRange = computed(() => startDate.length > 0 || endDate.length > 0);

const monthTitle = computed(() => `${MONTH_NAMES_ES[viewMonth.value] ?? ''} ${viewYear.value}`);

const cells = computed(() =>
  buildCalendarMonthCells(viewYear.value, viewMonth.value, effectiveTodayIso.value),
);

const canGoPrevMonth = computed(() => {
  if (!disablePast) {
    return true;
  }
  const todayParts = parseIsoDate(effectiveTodayIso.value);
  if (!todayParts) {
    return true;
  }
  return (
    viewYear.value > todayParts.year ||
    (viewYear.value === todayParts.year && viewMonth.value > todayParts.month)
  );
});

const draftDaysCount = computed(() => {
  if (!draftStart.value) {
    return 0;
  }
  const end = draftEnd.value || draftStart.value;
  return countInclusiveDays(draftStart.value, end);
});

const liveSummary = computed(() => {
  if (!draftStart.value) {
    return 'Sin vigencia límite';
  }
  return formatDateRangeSummary(draftStart.value, draftEnd.value || draftStart.value);
});

const applyButtonLabel = computed(() => {
  if (draftDaysCount.value === 1) {
    return 'Aplicar 1 día';
  }
  if (draftDaysCount.value > 1) {
    return `Aplicar ${draftDaysCount.value} días`;
  }
  return hasCommittedRange.value ? 'Mantener sin límite' : 'Aplicar sin límite';
});

const canClearDraft = computed(() => draftStart.value.length > 0 || draftEnd.value.length > 0);

function syncViewFromDraft(): void {
  const anchor =
    parseIsoDate(startDate) ?? parseIsoDate(endDate) ?? parseIsoDate(effectiveTodayIso.value);
  if (anchor) {
    viewYear.value = anchor.year;
    viewMonth.value = anchor.month;
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    draftStart.value = startDate;
    draftEnd.value = endDate;
    activeSlot.value = 'start';
    syncViewFromDraft();
  }
});

function openPicker(): void {
  if (!disabled) {
    open.value = true;
  }
}

function shiftMonth(delta: number): void {
  const next = new Date(Date.UTC(viewYear.value, viewMonth.value + delta, 1));
  viewYear.value = next.getUTCFullYear();
  viewMonth.value = next.getUTCMonth();
}

function handleDayClick(iso: string, isPast: boolean): void {
  if (disablePast && isPast) {
    return;
  }
  if (activeSlot.value === 'start') {
    draftStart.value = iso;
    if (draftEnd.value && iso > draftEnd.value) {
      draftEnd.value = '';
    }
    activeSlot.value = 'end';
    return;
  }
  if (!draftStart.value) {
    draftStart.value = iso;
    return;
  }
  if (iso < draftStart.value) {
    draftStart.value = iso;
    return;
  }
  draftEnd.value = iso;
}

function clearDraft(): void {
  draftStart.value = '';
  draftEnd.value = '';
  activeSlot.value = 'start';
}

function applyRange(): void {
  if (!draftStart.value) {
    emit('update:range', { startDate: '', endDate: '' });
    open.value = false;
    return;
  }
  emit('update:range', {
    startDate: draftStart.value,
    endDate: draftEnd.value || draftStart.value,
  });
  open.value = false;
}

function getDayCellClasses(
  iso: string,
  inCurrentMonth: boolean,
  isToday: boolean,
  isPast: boolean,
): string[] {
  const isDisabled = disablePast && isPast;
  const isStart = draftStart.value === iso;
  const isEnd = draftEnd.value === iso;
  const isInRange =
    draftStart.value.length > 0 &&
    draftEnd.value.length > 0 &&
    iso > draftStart.value &&
    iso < draftEnd.value;

  if (isStart || isEnd) {
    return ['rounded-lg bg-brand-primary font-bold text-brand-primary-ink'];
  }
  if (isInRange) {
    return ['rounded-none bg-brand-primary/15 font-semibold text-ink'];
  }
  const classes: string[] = ['rounded-lg'];
  if (isDisabled) {
    classes.push('cursor-not-allowed text-ink-muted/45 line-through opacity-45');
  } else {
    classes.push(
      inCurrentMonth ? 'text-ink hover:bg-surface-input' : 'text-ink-muted/65 hover:bg-surface-input',
    );
  }
  if (isToday) {
    classes.push('border-2 border-brand-primary font-bold');
  }
  return classes;
}
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="triggerId" class="text-xs font-semibold text-ink">{{ label }}</label>

    <button
      :id="triggerId"
      type="button"
      :disabled="disabled"
      aria-haspopup="dialog"
      :aria-expanded="open"
      class="flex min-h-touch w-full items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-input px-3 text-left text-sm transition-[background-color,border-color] duration-150 ease-pos hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-55"
      @click="openPicker"
    >
      <span
        class="min-w-0 truncate tabular-nums"
        :class="hasCommittedRange ? 'font-medium text-ink' : 'text-ink-muted'"
      >
        {{ triggerSummary }}
      </span>
      <Calendar class="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
    </button>

    <BottomSheet
      :open="open"
      :title="`Seleccionar ${label.toLowerCase()}`"
      placement="center"
      max-width="sm"
      @close="open = false"
    >
      <div class="flex flex-col gap-3">
        <fieldset class="grid grid-cols-2 gap-2 border-0 p-0">
          <legend class="sr-only">Ranura de fecha activa</legend>
          <button
            type="button"
            :aria-pressed="activeSlot === 'start'"
            class="flex min-h-touch flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left transition-[background-color,border-color] duration-150 ease-pos"
            :class="
              activeSlot === 'start'
                ? 'border-2 border-brand-primary bg-brand-primary/10 text-ink'
                : 'border-border-subtle/60 bg-surface-elevated text-ink-muted hover:bg-surface-input'
            "
            @click="activeSlot = 'start'"
          >
            <span class="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Inicio
            </span>
            <span class="text-sm font-bold tabular-nums text-ink">
              {{ draftStart ? formatShortDateEs(draftStart) : 'Sin elegir' }}
            </span>
          </button>

          <button
            type="button"
            :aria-pressed="activeSlot === 'end'"
            class="flex min-h-touch flex-col items-start justify-center rounded-lg border px-3 py-1.5 text-left transition-[background-color,border-color] duration-150 ease-pos"
            :class="
              activeSlot === 'end'
                ? 'border-2 border-brand-primary bg-brand-primary/10 text-ink'
                : 'border-border-subtle/60 bg-surface-elevated text-ink-muted hover:bg-surface-input'
            "
            @click="activeSlot = 'end'"
          >
            <span class="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              Fin
            </span>
            <span class="text-sm font-bold tabular-nums text-ink">
              {{ draftEnd ? formatShortDateEs(draftEnd) : 'Sin elegir' }}
            </span>
          </button>
        </fieldset>

        <output
          aria-live="polite"
          class="rounded-xl border border-border-subtle/50 bg-surface-input px-3 py-2 text-center text-sm font-semibold tabular-nums text-ink"
        >
          {{ liveSummary }}
        </output>

        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Mes anterior"
            :disabled="!canGoPrevMonth"
            class="inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-ink transition-colors duration-150 ease-pos hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-40"
            @click="shiftMonth(-1)"
          >
            <ChevronLeft class="h-5 w-5" aria-hidden="true" />
          </button>
          <p class="font-display text-base font-bold text-ink">{{ monthTitle }}</p>
          <button
            type="button"
            aria-label="Mes siguiente"
            class="inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated text-ink transition-colors duration-150 ease-pos hover:bg-surface-input"
            @click="shiftMonth(1)"
          >
            <ChevronRight class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div class="grid grid-cols-7 gap-y-1 text-center" aria-hidden="true">
          <span
            v-for="weekday in WEEKDAY_LABELS_ES"
            :key="weekday"
            class="py-1 text-xs font-bold uppercase tracking-wide text-ink-muted"
          >
            {{ weekday }}
          </span>
        </div>

        <div class="grid grid-cols-7 gap-y-1">
          <button
            v-for="cell in cells"
            :key="cell.iso"
            type="button"
            :disabled="disablePast && cell.isPast"
            :aria-label="`${formatShortDateEs(cell.iso, true)}${cell.isToday ? ', hoy' : ''}`"
            :aria-current="cell.isToday ? 'date' : undefined"
            :aria-pressed="draftStart === cell.iso || draftEnd === cell.iso"
            class="relative flex min-h-10 w-full items-center justify-center text-sm tabular-nums transition-colors duration-100 ease-pos sm:min-h-11"
            :class="getDayCellClasses(cell.iso, cell.inCurrentMonth, cell.isToday, cell.isPast)"
            @click="handleDayClick(cell.iso, cell.isPast)"
          >
            <span>{{ cell.day }}</span>
            <span
              v-if="cell.isToday && draftStart !== cell.iso && draftEnd !== cell.iso"
              aria-hidden="true"
              class="absolute bottom-1 h-1 w-1 rounded-full bg-brand-primary"
            />
          </button>
        </div>
      </div>

      <template #footer>
        <div class="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
          <TouchButton variant="secondary" :disabled="!canClearDraft" @click="clearDraft">
            Limpiar
          </TouchButton>
          <TouchButton variant="primary" @click="applyRange">
            {{ applyButtonLabel }}
          </TouchButton>
        </div>
      </template>
    </BottomSheet>
  </div>
</template>
