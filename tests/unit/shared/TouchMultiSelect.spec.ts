/**
 * @file TouchMultiSelect.spec.ts
 * @description Pruebas de componente de `TouchMultiSelect.vue`: selección múltiple con borrador
 * local, contador tabular en disparador, búsqueda difusa automática (`> 4` opciones), limpiar y aplicar.
 * @satisfies RF-06, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import TouchMultiSelect from '@/shared/components/TouchMultiSelect.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';

const subOptions = [
  { value: 's1', label: 'Acrílico', searchText: 'acrilico' },
  { value: 's2', label: 'Holográfico', searchText: 'holografico' },
  { value: 's3', label: 'Lucha Libre', searchText: 'lucha libre' },
  { value: 's4', label: 'Fantasía', searchText: 'fantasia' },
  { value: 's5', label: 'Kawaii', searchText: 'kawaii' },
] as const;

describe('TouchMultiSelect.vue — selector múltiple táctil con búsqueda difusa', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearOverlayStack();
  });

  it('muestra etiqueta según cantidad seleccionada, filtra difusamente, limpia y emite al aplicar', async () => {
    const wrapper = mount(TouchMultiSelect, {
      props: {
        modelValue: [],
        options: subOptions,
        label: 'Subcategorías',
        placeholder: 'Subcategorías',
        searchPlaceholder: 'Buscar subcategoría',
      },
    });
    wrappers.push(wrapper);

    expect(wrapper.get('button[aria-haspopup="dialog"]').text()).toBe('Subcategorías');

    // Abrir diálogo: > 4 opciones activa búsqueda automática
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    const searchInput = wrapper.get('input[type="search"]');
    await searchInput.setValue('holo');
    expect(wrapper.findAll('ul li')).toHaveLength(1);
    expect(wrapper.text()).toContain('Holográfico');

    await wrapper
      .findAll('ul li button')
      .find((btn) => btn.text().includes('Holográfico'))!
      .trigger('click');
    await wrapper.get('button[aria-label="Limpiar búsqueda"]').trigger('click');
    await wrapper
      .findAll('ul li button')
      .find((btn) => btn.text().includes('Fantasía'))!
      .trigger('click');

    // Aplicar emite ambas selecciones
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar')!
      .trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([['s2', 's4']]);

    // Con 1 opción muestra el nombre; con 2 muestra contador
    await wrapper.setProps({ modelValue: ['s2'] });
    expect(wrapper.get('button[aria-haspopup="dialog"]').text()).toBe('Holográfico');
    await wrapper.setProps({ modelValue: ['s2', 's4'] });
    expect(wrapper.get('button[aria-haspopup="dialog"]').text()).toBe('Subcategorías (2)');

    // Abrir, quitar una, limpiar y aplicar emite arreglo vacío
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    await wrapper
      .findAll('ul li button')
      .find((btn) => btn.text().includes('Holográfico'))!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Limpiar')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Aplicar')!
      .trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([[]]);
  });

  it('no abre diálogo cuando está deshabilitado y muestra estado vacío al no haber coincidencias', async () => {
    const disabledWrapper = mount(TouchMultiSelect, {
      props: {
        modelValue: [],
        options: subOptions,
        label: 'Subcategorías',
        disabled: true,
      },
    });
    wrappers.push(disabledWrapper);
    await disabledWrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    expect(disabledWrapper.find('dialog').exists()).toBe(false);

    const wrapper = mount(TouchMultiSelect, {
      props: {
        modelValue: [],
        options: subOptions,
        label: 'Subcategorías',
        emptyMessage: 'Sin coincidencias',
      },
    });
    wrappers.push(wrapper);
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    await wrapper.get('input[type="search"]').setValue('zzzzzz');
    expect(wrapper.text()).toContain('Sin coincidencias');
  });
});
