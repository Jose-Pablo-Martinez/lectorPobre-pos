/**
 * @file formControls.spec.ts
 * @description Pruebas reales para los controles táctiles Neo-Pop compartidos (`TouchSwitch`,
 * `TouchSelect`, `DateRangePicker`) y los helpers puros de calendario (`calendarDate.ts`).
 * @satisfies RF-32, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import DateRangePicker, { type DateRangeValue } from '@/shared/components/DateRangePicker.vue';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import TouchSwitch from '@/shared/components/TouchSwitch.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';
import {
  WEEKDAY_LABELS_ES,
  buildCalendarMonthCells,
  countInclusiveDays,
  formatDateRangeSummary,
  formatShortDateEs,
  getLocalTodayIso,
  parseIsoDate,
} from '@/shared/utils/calendarDate';

describe('Controles táctiles Neo-Pop y utilidades de calendario', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];
  const track = <T extends ReturnType<typeof mount>>(wrapper: T): T => {
    wrappers.push(wrapper);
    return wrapper;
  };

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearOverlayStack();
  });

  it('calendarDate calcula etiquetas de 2 letras, hoy, pasados, conteo y resúmenes sin desfase UTC', () => {
    expect(WEEKDAY_LABELS_ES).toEqual(['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']);
    expect(getLocalTodayIso(new Date(2026, 11, 21, 23, 59))).toBe('2026-12-21');
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('no-fecha')).toBeNull();
    expect(parseIsoDate('2026-12-21')).toEqual({ year: 2026, month: 11, day: 21 });
    expect(formatShortDateEs('invalida')).toBe('invalida');
    expect(countInclusiveDays('2026-12-21', '2026-12-25')).toBe(5);
    expect(countInclusiveDays('2026-12-25', '2026-12-21')).toBe(0);
    expect(countInclusiveDays('', '2026-12-21')).toBe(0);
    expect(formatDateRangeSummary('', '')).toBe('');
    expect(formatDateRangeSummary('2026-12-21', '')).toBe('Desde 21 dic');
    expect(formatDateRangeSummary('', '2026-12-25')).toBe('Hasta 25 dic');
    expect(formatDateRangeSummary('2026-12-25', '2026-12-21')).toBe('');
    expect(formatDateRangeSummary('2026-12-21', '2026-12-21')).toBe('1 día · 21 dic');
    expect(formatDateRangeSummary('2026-12-21', '2026-12-25')).toBe('5 días · 21 dic – 25 dic');
    expect(formatDateRangeSummary('2026-12-30', '2027-01-03')).toBe(
      '5 días · 30 dic 2026 – 3 ene 2027',
    );

    const cells = buildCalendarMonthCells(2026, 11, '2026-12-21');
    expect(cells.length % 7).toBe(0);
    expect(cells.find((cell) => cell.iso === '2026-12-21')?.isToday).toBe(true);
    expect(cells.find((cell) => cell.iso === '2026-12-20')?.isPast).toBe(true);
    expect(cells.find((cell) => cell.iso === '2026-12-22')?.isPast).toBe(false);
  });

  it('TouchSwitch alterna estado con <input type="checkbox"> nativo y soporta tono danger/disabled', async () => {
    const wrapper = track(
      mount(TouchSwitch, {
        props: {
          modelValue: false,
          label: 'Aplicación automática',
          description: 'Se activa en caja',
          'onUpdate:modelValue': (val: boolean) => {
            void wrapper.setProps({ modelValue: val });
          },
        },
      }),
    );

    expect(wrapper.text()).toContain('Aplicación automática');
    expect(wrapper.text()).toContain('Se activa en caja');
    await wrapper.get('input[type="checkbox"]').setValue(true);
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([true]);

    await wrapper.setProps({ tone: 'danger', disabled: true });
    expect(wrapper.get('input[type="checkbox"]').attributes('disabled')).toBeDefined();
  });

  it('TouchSelect abre diálogo centrado, soporta búsqueda difusa (tildes/typos/sinónimos/searchText) e invalid', async () => {
    const options = Array.from({ length: 10 }, (_, idx) => ({
      value: `opt-${idx + 1}`,
      label: idx === 9 ? 'Sticker Periquito' : `Opción ${idx + 1}`,
      description: idx === 9 ? 'Holográfico' : undefined,
      searchText: idx === 9 ? 'STK-PRQ-01' : undefined,
    }));
    const wrapper = track(
      mount(TouchSelect, {
        props: {
          modelValue: 'opt-1',
          options,
          label: 'Producto objetivo',
          placeholder: 'Elegir',
          invalid: true,
          'onUpdate:modelValue': (val: string) => {
            void wrapper.setProps({ modelValue: val });
          },
        },
      }),
    );

    expect(wrapper.get('button').attributes('aria-invalid')).toBe('true');
    expect(wrapper.get('button').classes()).toContain('border-status-danger');
    expect(wrapper.get('button').text()).toContain('Opción 1');
    await wrapper.get('button').trigger('click');
    expect(wrapper.get('dialog').attributes('aria-modal')).toBe('true');

    // Sinónimo ("calcomania" -> "sticker") y typo ("perikito" -> "periquito")
    await wrapper.get('input[type="search"]').setValue('calcomania periquito');
    expect(wrapper.findAll('ul li')).toHaveLength(1);

    await wrapper.get('button[aria-label="Limpiar búsqueda"]').trigger('click');
    expect(wrapper.findAll('ul li')).toHaveLength(10);

    await wrapper.get('input[type="search"]').setValue('stk prq');
    expect(wrapper.findAll('ul li')).toHaveLength(1);

    await wrapper.get('input[type="search"]').setValue('inexistente');
    expect(wrapper.text()).toContain('Sin opciones disponibles');

    await wrapper.get('input[type="search"]').setValue('holografico');
    await wrapper.get('ul li button').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['opt-10']);
    expect(wrapper.find('dialog').exists()).toBe(false);

    // Con searchable: true muestra buscador aunque haya <= 8 opciones
    const compactSelect = track(
      mount(TouchSelect, {
        props: {
          modelValue: '',
          options: [{ value: 'a', label: 'Categoría Llaveros' }],
          label: 'Categoría',
          searchable: true,
        },
      }),
    );
    await compactSelect.get('button').trigger('click');
    expect(compactSelect.find('input[type="search"]').exists()).toBe(true);
    await compactSelect.get('input[type="search"]').setValue('yavero');
    expect(compactSelect.findAll('ul li')).toHaveLength(1);

    // Con disabled no debe abrir el diálogo
    await wrapper.setProps({ disabled: true });
    await wrapper.get('button').trigger('click');
    expect(wrapper.find('dialog').exists()).toBe(false);
  });

  it('DateRangePicker deshabilita días pasados, marca hoy, resume rango en días y usa acción explícita', async () => {
    const wrapper = track(
      mount(DateRangePicker, {
        props: {
          startDate: '',
          endDate: '',
          todayIso: '2026-12-21',
          'onUpdate:range': (range: DateRangeValue) => {
            void wrapper.setProps({ startDate: range.startDate, endDate: range.endDate });
          },
        },
      }),
    );

    expect(wrapper.get('button').text()).toContain('Sin fecha límite');
    await wrapper.get('button').trigger('click');

    // Encabezados de 2 letras y día de hoy marcado
    expect(wrapper.text()).toContain('Ma');
    expect(wrapper.text()).toContain('Mi');
    expect(wrapper.text()).toContain('Sá');
    expect(wrapper.text()).toContain('Do');
    const prevMonthBtn = wrapper.get('button[aria-label="Mes anterior"]');
    expect(prevMonthBtn.attributes('disabled')).toBeDefined();

    const pastBtn = wrapper.get('button[aria-label="20 dic 2026"]');
    expect(pastBtn.attributes('disabled')).toBeDefined();

    const todayBtn = wrapper.get('button[aria-label="21 dic 2026, hoy"]');
    expect(todayBtn.attributes('aria-current')).toBe('date');

    // Ranuras explícitas Inicio / Fin y resumen informativo puro
    const getSlotButton = (label: string) =>
      wrapper
        .findAll('dialog fieldset button')
        .find((btn) => btn.text().includes(label))!;
    expect(getSlotButton('Inicio').attributes('aria-pressed')).toBe('true');
    expect(getSlotButton('Fin').attributes('aria-pressed')).toBe('false');
    expect(wrapper.get('dialog output').text()).toBe('Sin vigencia límite');

    // Seleccionar 1 día -> avanza automáticamente a ranura Fin y el resumen es solo informativo
    await todayBtn.trigger('click');
    expect(wrapper.text()).toContain('Aplicar 1 día');
    expect(wrapper.get('dialog output').text()).toBe('1 día · 21 dic');
    expect(getSlotButton('Inicio').text()).toContain('21 dic');
    expect(getSlotButton('Fin').attributes('aria-pressed')).toBe('true');

    // Seleccionar fecha final -> 5 días
    await wrapper.get('button[aria-label="25 dic 2026"]').trigger('click');
    expect(wrapper.get('dialog output').text()).toBe('5 días · 21 dic – 25 dic');
    expect(wrapper.text()).toContain('Aplicar 5 días');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar 5 días')!
      .trigger('click');
    expect(wrapper.emitted('update:range')?.[0]).toEqual([
      { startDate: '2026-12-21', endDate: '2026-12-25' },
    ]);
    expect(wrapper.get('button').text()).toContain('5 días · 21 dic – 25 dic');

    // Reabrir, navegar al mes siguiente y anterior, limpiar -> "Mantener sin límite"
    await wrapper.get('button').trigger('click');
    await wrapper.get('button[aria-label="Mes siguiente"]').trigger('click');
    expect(wrapper.text()).toContain('Enero 2027');
    await wrapper.get('button[aria-label="Mes anterior"]').trigger('click');
    expect(wrapper.text()).toContain('Diciembre 2026');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Limpiar')!
      .trigger('click');
    expect(wrapper.text()).toContain('Mantener sin límite');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Mantener sin límite')!
      .trigger('click');
    expect(wrapper.emitted('update:range')?.[1]).toEqual([{ startDate: '', endDate: '' }]);

    // Con ranura Inicio/Fin explícita: cambiar inicio y elegir fin menor reasigna inicio
    await wrapper.get('button').trigger('click');
    await getSlotButton('Fin').trigger('click');
    await wrapper.get('button[aria-label="25 dic 2026"]').trigger('click');
    expect(wrapper.get('dialog output').text()).toBe('1 día · 25 dic');
    await wrapper.get('button[aria-label="22 dic 2026"]').trigger('click');
    expect(wrapper.get('dialog output').text()).toBe('1 día · 22 dic');
    await getSlotButton('Inicio').trigger('click');
    await wrapper.get('button[aria-label="26 dic 2026"]').trigger('click');
    expect(wrapper.get('dialog output').text()).toBe('1 día · 26 dic');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar 1 día')!
      .trigger('click');
    expect(wrapper.emitted('update:range')?.[2]).toEqual([
      { startDate: '2026-12-26', endDate: '2026-12-26' },
    ]);
  });
});
