/**
 * @file ProductFormSheet.spec.ts
 * @description Pruebas de componente de `ProductFormSheet.vue`, `ProductMetadataFields.vue`,
 * `ProductVariantsEditor.vue` y `VariantAttributesEditor.vue`.
 * @satisfies RF-01, RF-02, RC-01, RC-02
 */
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { Category, ProductWithVariants, Subcategory } from '@/core/domain';
import ProductFormSheet from '@/modules/inventory/components/ProductFormSheet.vue';
import type { SaveProductRequest } from '@/modules/inventory/utils/productFormPayload';

const CATEGORIES: readonly Category[] = [
  { id: 'cat-1', sanityId: null, name: 'Llaveros', slug: 'llaveros', sortOrder: 1, updatedAt: '' },
  { id: 'cat-2', sanityId: null, name: 'Pines', slug: 'pines', sortOrder: 2, updatedAt: '' },
];

const SUBCATEGORIES: readonly Subcategory[] = [
  {
    id: 'sub-1',
    sanityId: null,
    categoryId: 'cat-1',
    name: 'Dragones',
    slug: 'dragones',
    sortOrder: 1,
    updatedAt: '',
  },
];

function makeExisting(): ProductWithVariants {
  const now = '2026-12-22T10:00:00.000Z';
  return {
    id: 'prod-1',
    sanityId: null,
    name: 'Llavero Base',
    slug: 'llavero-base',
    description: null,
    categoryId: 'cat-1',
    isActive: true,
    productScope: 'pos_only',
    remoteImageUrl: null,
    localImagePath: 'file:///base.jpg',
    sanityRev: null,
    sanityUpdatedAt: null,
    createdAt: now,
    updatedAt: now,
    subcategoryIds: ['sub-1'],
    keywords: ['llavero'],
    variants: [
      {
        id: 'var-1',
        productId: 'prod-1',
        sanityVariantKey: null,
        sku: 'LLA-1',
        label: 'Estándar',
        isDefault: true,
        stock: 3,
        priceCents: 9500,
        costCents: 3000,
        isActive: true,
        lowStockThreshold: null,
        remoteImageUrl: null,
        localImagePath: null,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

describe('ProductFormSheet.vue — Alta, variantes, atributos, categorías y validaciones', () => {
  it('valida campos obligatorios, llena metadatos y emite payload pos_only simple', async () => {
    const pickImage = vi.fn(() => Promise.resolve('file:///foto.jpg'));
    const wrapper = mount(ProductFormSheet, {
      props: {
        open: false,
        product: null,
        categories: CATEGORIES,
        subcategories: SUBCATEGORIES,
        pickImage,
      },
    });
    await wrapper.setProps({ open: true });

    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('Falta capturar');

    await wrapper.find('input[placeholder="Ej. Llavero Dragón Acrílico"]').setValue('Llavero Michi');
    await wrapper.find('textarea').setValue('Descripción interna');
    await wrapper.find('input[placeholder="Ej. dragon, acrilico, tornasol"]').setValue('michi, gato');

    const decimalInputs = wrapper.findAll('input[inputmode="decimal"]');
    await decimalInputs[0]?.setValue('85.00');
    await decimalInputs[1]?.setValue('25.00');

    await wrapper.find('input[placeholder="Opcional"]').setValue('MICHI-1');
    const numericInputs = wrapper.findAll('input[inputmode="numeric"]');
    await numericInputs[0]?.setValue('6');
    await numericInputs[1]?.setValue('2');

    const subBtn = wrapper.findAll('button').find((btn) => btn.text().trim() === 'Dragones');
    await subBtn?.trigger('click');

    const pickBtn = wrapper.findAll('button').find((btn) => btn.text().includes('Elegir imagen'));
    await pickBtn?.trigger('click');
    await wrapper.vm.$nextTick();
    expect(pickImage).toHaveBeenCalledOnce();

    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('save')?.[0]?.[0] as SaveProductRequest;
    expect(emitted.mode).toBe('create');
    if (emitted.mode === 'create') {
      expect(emitted.input.name).toBe('Llavero Michi');
      expect(emitted.input.description).toBe('Descripción interna');
      expect(emitted.input.keywords).toEqual(['michi', 'gato']);
      expect(emitted.input.subcategoryIds).toEqual(['sub-1']);
      expect(emitted.input.variants?.[0]?.priceCents).toBe(8500);
      expect(emitted.input.variants?.[0]?.costCents).toBe(2500);
      expect(emitted.input.variants?.[0]?.stock).toBe(6);
      expect(emitted.input.variants?.[0]?.lowStockThreshold).toBe(2);
    }

    await wrapper.setProps({ open: false });
  });

  it('cambia a multi-variante, edita/elimina atributos, elige imagen de variante y exige Sanity ID', async () => {
    const pickImage = vi.fn(() => Promise.resolve('file:///var-img.jpg'));
    const wrapper = mount(ProductFormSheet, {
      props: {
        open: false,
        product: null,
        categories: CATEGORIES,
        subcategories: SUBCATEGORIES,
        pickImage,
      },
    });
    await wrapper.setProps({ open: true });

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Sincronizar con Web'))
      ?.trigger('click');

    await wrapper.find('input[placeholder="Ej. Llavero Dragón Acrílico"]').setValue('Pin Sol');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.find('[role="alert"]').text()).toContain('Sanity');

    await wrapper.find('input[placeholder="Ej. product-llavero-dragon"]').setValue('san-sol');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Múltiples variantes'))
      ?.trigger('click');

    await wrapper
      .find('input[placeholder="Ej. Rojo, Chico o Holográfico"]')
      .setValue('Dorado');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Agregar variante'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Variante 2');

    await wrapper.find('button[aria-label="Quitar variante 2"]').trigger('click');
    expect(wrapper.text()).toContain('Variante 2');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Quitar')
      ?.trigger('click');
    expect(wrapper.text()).not.toContain('Variante 2');

    // Elegir y quitar imagen de la variante
    const pickButtons = wrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Elegir imagen'));
    await pickButtons[1]?.trigger('click');
    await wrapper.vm.$nextTick();
    expect(pickImage).toHaveBeenCalledOnce();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Quitar imagen'))
      ?.trigger('click');

    // Flujo en 2 pasos para atributos: rechaza incompleto, agrega válido y confirma borrado
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Agregar atributo'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Cada atributo debe incluir nombre y valor');

    await wrapper.find('input[placeholder="Nombre (ej. Color)"]').setValue('Acabado');
    await wrapper.find('input[placeholder="Valor (ej. Tornasol)"]').setValue('Brillante');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Agregar atributo'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Acabado:');
    expect(wrapper.text()).toContain('Brillante');

    await wrapper.find('button[aria-label="Quitar atributo 1"]').trigger('click');
    expect(wrapper.text()).toContain('Brillante');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Quitar')
      ?.trigger('click');
    expect(wrapper.text()).not.toContain('Acabado:');

    // Volver a simple y otra vez a multi-variante
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Producto simple'))
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Múltiples variantes'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Variante 1');
  });

  it('hidrata edición, agrega variante adicional, cambia categoría y quita imagen', async () => {
    const wrapper = mount(ProductFormSheet, {
      props: {
        open: false,
        product: makeExisting(),
        categories: CATEGORIES,
        subcategories: SUBCATEGORIES,
        pickImage: () => Promise.resolve(null),
      },
    });
    await wrapper.setProps({ open: true });
    expect(wrapper.text()).toContain('Editar producto');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Quitar imagen'))
      ?.trigger('click');
    expect(wrapper.text()).not.toContain('Quitar imagen');

    // Agregar variante adicional sobre producto existente simple y quitar con confirmación en 2 pasos
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Agregar variante adicional'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Variante 2');
    await wrapper.find('button[aria-label="Quitar variante 2"]').trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Quitar')
      ?.trigger('click');
    expect(wrapper.text()).not.toContain('Variante 2');

    // Deseleccionar subcategoría con toggle
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Dragones')
      ?.trigger('click');

    // Cambiar categoría limpia automáticamente subcategorías incompatibles
    const metaFields = wrapper.findComponent({ name: 'ProductMetadataFields' });
    metaFields.vm.$emit('change-category', 'cat-2');
    await wrapper.vm.$nextTick();

    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('save')?.[0]?.[0] as SaveProductRequest;
    expect(emitted.mode).toBe('update');
    if (emitted.mode === 'update') {
      expect(emitted.previousImagePaths).toEqual(['file:///base.jpg']);
      expect(emitted.patch.categoryId).toBe('cat-2');
      expect(emitted.patch.subcategoryIds).toEqual([]);
      expect(emitted.deletedVariantIds).toEqual([]);
    }

    // Cancelar emite evento close
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('mantiene variantes existentes plegadas, expande al editar o fallar validación y permite eliminarlas', async () => {
    const base = makeExisting();
    const multiProduct: ProductWithVariants = {
      ...base,
      variants: [
        { ...base.variants[0]!, id: 'var-a', label: 'Dorado', isDefault: true, sortOrder: 0 },
        {
          ...base.variants[0]!,
          id: 'var-b',
          label: 'Plateado',
          isDefault: false,
          sku: 'LLA-2',
          localImagePath: 'file:///silver.jpg',
          sortOrder: 1,
        },
      ],
    };

    const wrapper = mount(ProductFormSheet, {
      props: {
        open: false,
        product: multiProduct,
        categories: CATEGORIES,
        subcategories: SUBCATEGORIES,
        pickImage: () => Promise.resolve(null),
      },
    });
    await wrapper.setProps({ open: true });

    // Variantes existentes inician contraídas (aria-expanded="false")
    const toggleButtons = wrapper.findAll('article button[aria-expanded]');
    expect(toggleButtons).toHaveLength(2);
    expect(toggleButtons[0]?.attributes('aria-expanded')).toBe('false');
    expect(toggleButtons[1]?.attributes('aria-expanded')).toBe('false');
    expect(wrapper.text()).toContain('Dorado');
    expect(wrapper.text()).toContain('Plateado');

    // Expandir la primera variante y vaciar su etiqueta para verificar auto-expansión en error
    await toggleButtons[0]?.trigger('click');
    expect(toggleButtons[0]?.attributes('aria-expanded')).toBe('true');
    const labelInput = wrapper.find('input[placeholder="Ej. Rojo, Chico o Holográfico"]');
    await labelInput.setValue('');
    await toggleButtons[0]?.trigger('click');
    expect(toggleButtons[0]?.attributes('aria-expanded')).toBe('false');

    await wrapper.find('form').trigger('submit.prevent');
    expect(toggleButtons[0]?.attributes('aria-expanded')).toBe('true');
    expect(wrapper.find('[role="alert"]').text()).toContain('etiqueta');

    // Restaurar etiqueta y eliminar la segunda variante existente (contraída) en 2 pasos
    await wrapper.find('input[placeholder="Ej. Rojo, Chico o Holográfico"]').setValue('Dorado');
    await wrapper.find('button[aria-label="Quitar variante 2"]').trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Quitar')
      ?.trigger('click');

    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('save')?.[0]?.[0] as SaveProductRequest;
    expect(emitted.mode).toBe('update');
    if (emitted.mode === 'update') {
      expect(emitted.deletedVariantIds).toEqual(['var-b']);
      expect(emitted.previousImagePaths).toContain('file:///silver.jpg');
    }
  });
});
