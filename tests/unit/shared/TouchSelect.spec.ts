/**
 * @file TouchSelect.spec.ts
 * @description Pruebas de componente de `TouchSelect.vue` sobre el núcleo compartido
 * `TouchOptionField.vue`: selección simple (incluido valor `''`), búsqueda difusa automática
 * (`> 8` opciones) y forzada, limpieza al cerrar, estados `invalid` / `disabled`, descripciones
 * opcionales y ausencia de pie `<footer>` en selección simple.
 * @satisfies RF-06, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import TouchSelect from '@/shared/components/TouchSelect.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';

const nineOptions = [
  { value: '', label: 'Todas', description: 'Mostrar todo el catálogo' },
  { value: 'c1', label: 'Llaveros', searchText: 'acrilico' },
  { value: 'c2', label: 'Prints', searchText: 'poster arte' },
  { value: 'c3', label: 'Stickers', searchText: 'calcomanias' },
  { value: 'c4', label: 'Pines', searchText: 'esmalte' },
  { value: 'c5', label: 'Separamadores', searchText: 'marcapaginas' },
  { value: 'c6', label: 'Postales', searchText: 'tarjeta' },
  { value: 'c7', label: 'Libretas', searchText: 'cuaderno' },
  { value: 'c8', label: 'Accesorios', searchText: 'bolsa tote' },
] as const;

describe('TouchSelect.vue — selector táctil simple con TouchOptionField', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    clearOverlayStack();
  });

  it('marca opción vacía como seleccionada, filtra con búsqueda difusa y emite sin renderizar footer', async () => {
    const wrapper = mount(TouchSelect, {
      props: {
        modelValue: '',
        options: nineOptions,
        label: 'Categoría',
        searchPlaceholder: 'Buscar categoría',
      },
    });
    wrappers.push(wrapper);

    expect(wrapper.get('button[aria-haspopup="dialog"]').text()).toBe('Todas');

    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    expect(wrapper.find('dialog footer').exists()).toBe(false);
    expect(wrapper.text()).toContain('Mostrar todo el catálogo');

    // La opción con value='' debe figurar marcada como aria-pressed="true"
    const allOptionBtn = wrapper
      .findAll('ul li button')
      .find((btn) => btn.text().includes('Todas'));
    expect(allOptionBtn?.attributes('aria-pressed')).toBe('true');

    // > 8 opciones activa búsqueda automática
    const searchInput = wrapper.get('input[type="search"]');
    await searchInput.setValue('calcomanias');
    expect(wrapper.findAll('ul li')).toHaveLength(1);
    expect(wrapper.text()).toContain('Stickers');

    // Seleccionar emite valor y cierra diálogo limpiando el buscador
    await wrapper.get('ul li button').trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['c3']);
    expect(wrapper.find('dialog').exists()).toBe(false);

    // Al reabrir debe haber limpiado searchQuery
    await wrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    expect((wrapper.get('input[type="search"]').element as HTMLInputElement).value).toBe('');
  });

  it('soporta estado inválido, deshabilitado y búsqueda forzada con estado vacío', async () => {
    const invalidWrapper = mount(TouchSelect, {
      props: {
        modelValue: 'missing',
        options: nineOptions.slice(0, 2),
        label: 'Categoría',
        placeholder: 'Elegir categoría',
        invalid: true,
        hideLabel: true,
        searchable: true,
        emptyMessage: 'Nada por aquí',
      },
    });
    wrappers.push(invalidWrapper);

    const trigger = invalidWrapper.get('button[aria-haspopup="dialog"]');
    expect(trigger.attributes('aria-invalid')).toBe('true');
    expect(trigger.attributes('aria-label')).toBe('Categoría');
    expect(trigger.text()).toBe('Elegir categoría');

    await trigger.trigger('click');
    await invalidWrapper.get('input[type="search"]').setValue('zzzzzz');
    expect(invalidWrapper.text()).toContain('Nada por aquí');
    await invalidWrapper.get('button[aria-label="Limpiar búsqueda"]').trigger('click');
    expect(invalidWrapper.findAll('ul li')).toHaveLength(2);

    const disabledWrapper = mount(TouchSelect, {
      props: {
        modelValue: 'c1',
        options: nineOptions.slice(0, 2),
        label: 'Categoría',
        disabled: true,
      },
    });
    wrappers.push(disabledWrapper);
    await disabledWrapper.get('button[aria-haspopup="dialog"]').trigger('click');
    expect(disabledWrapper.find('dialog').exists()).toBe(false);
  });
});
