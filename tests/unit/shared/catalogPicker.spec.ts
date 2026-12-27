import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Category, ProductWithVariants, Subcategory } from '@/core/domain';
import ProductSelectorCard from '@/shared/components/ProductSelectorCard.vue';
import VariantQuickPickerModal from '@/shared/components/VariantQuickPickerModal.vue';
import VisualCatalogPicker from '@/shared/components/VisualCatalogPicker.vue';
import { clearOverlayStack } from '@/shared/composables/useModalStack';

const NOW = '2026-04-01T12:00:00.000Z';

const categories: Category[] = [
  {
    id: 'cat-key',
    sanityId: null,
    name: 'Llaveros',
    slug: 'llaveros',
    sortOrder: 1,
    updatedAt: NOW,
  },
  { id: 'cat-pin', sanityId: null, name: 'Pines', slug: 'pines', sortOrder: 2, updatedAt: NOW },
];

const subcategories: Subcategory[] = [
  {
    id: 'sub-drag',
    sanityId: null,
    categoryId: 'cat-key',
    name: 'Dragones',
    slug: 'dragones',
    sortOrder: 1,
    updatedAt: NOW,
  },
  {
    id: 'sub-cat',
    sanityId: null,
    categoryId: 'cat-key',
    name: 'Gatos',
    slug: 'gatos',
    sortOrder: 2,
    updatedAt: NOW,
  },
];

const simpleProduct: ProductWithVariants = {
  id: 'prod-simple',
  sanityId: null,
  name: 'Pin Zorro',
  slug: 'pin-zorro',
  description: null,
  categoryId: 'cat-pin',
  isActive: true,
  productScope: 'pos_only',
  remoteImageUrl: null,
  localImagePath: null,
  sanityRev: null,
  sanityUpdatedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  subcategoryIds: [],
  keywords: ['zorro'],
  variants: [
    {
      id: 'var-simple',
      productId: 'prod-simple',
      sanityVariantKey: null,
      sku: 'PIN-01',
      label: 'Única',
      isDefault: true,
      stock: 8,
      priceCents: 6500,
      costCents: 2000,
      isActive: true,
      lowStockThreshold: null,
      remoteImageUrl: null,
      localImagePath: null,
      sortOrder: 0,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
};

const multiVariantProduct: ProductWithVariants = {
  id: 'prod-multi',
  sanityId: 'san-1',
  name: 'Llavero Dragón Acrílico',
  slug: 'llavero-dragon',
  description: null,
  categoryId: 'cat-key',
  isActive: true,
  productScope: 'web_sync',
  remoteImageUrl: null,
  localImagePath: 'file:///parent.jpg',
  sanityRev: null,
  sanityUpdatedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  subcategoryIds: ['sub-drag'],
  keywords: ['dragon', 'acrilico'],
  variants: [
    {
      id: 'var-red',
      productId: 'prod-multi',
      sanityVariantKey: 'v1',
      sku: 'LLA-RED',
      label: 'Rojo',
      isDefault: true,
      stock: 0,
      priceCents: 9500,
      costCents: 3000,
      isActive: true,
      lowStockThreshold: null,
      remoteImageUrl: null,
      localImagePath: null,
      sortOrder: 0,
      createdAt: NOW,
      updatedAt: NOW,
      attributes: [{ variantId: 'var-red', attrName: 'Color', attrValue: 'Rojo' }],
    },
    {
      id: 'var-blue',
      productId: 'prod-multi',
      sanityVariantKey: 'v2',
      sku: 'LLA-BLU',
      label: 'Azul',
      isDefault: false,
      stock: 4,
      priceCents: 11000,
      costCents: 3500,
      isActive: true,
      lowStockThreshold: null,
      remoteImageUrl: null,
      localImagePath: null,
      sortOrder: 1,
      createdAt: NOW,
      updatedAt: NOW,
      attributes: [{ variantId: 'var-blue', attrName: 'Color', attrValue: 'Azul' }],
    },
  ],
};

describe('Selector visual reutilizable (`ProductSelectorCard`, `VariantQuickPickerModal`, `VisualCatalogPicker`)', () => {
  const wrappers: Array<ReturnType<typeof mount>> = [];
  const originalWidth = window.innerWidth;
  const originalHeight = window.innerHeight;

  const setViewport = (width: number, height: number): void => {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
    window.dispatchEvent(new Event('resize'));
  };

  const track = <T extends ReturnType<typeof mount>>(wrapper: T): T => {
    wrappers.push(wrapper);
    return wrapper;
  };

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop()?.unmount();
    }
    setViewport(originalWidth, originalHeight);
    clearOverlayStack();
  });

  it('agrega producto simple en 1 toque y abre selector para múltiples variantes', async () => {
    const simpleCard = track(
      mount(ProductSelectorCard, { props: { product: simpleProduct, categoryName: 'Pines' } }),
    );
    expect(simpleCard.text()).toContain('$65.00');
    await simpleCard.get('button').trigger('click');
    expect(simpleCard.emitted('select-simple')?.[0]).toEqual([simpleProduct.variants[0]]);

    const multiCard = track(
      mount(ProductSelectorCard, {
        props: { product: multiVariantProduct, categoryName: 'Llaveros' },
      }),
    );
    expect(multiCard.text()).toContain('Desde $95.00');
    expect(multiCard.text()).toContain('2 variantes disponibles');
    await multiCard.get('button').trigger('click');
    expect(multiCard.emitted('open-variants')?.[0]).toEqual([multiVariantProduct]);

    const soldOutCard = track(
      mount(ProductSelectorCard, {
        props: { product: simpleProduct, availableStockByVariantId: { 'var-simple': 0 } },
      }),
    );
    expect(soldOutCard.get('button').attributes('disabled')).toBeDefined();
    expect(soldOutCard.text()).toContain('Agotado');
  });

  it('VariantQuickPickerModal usa input radio nativo y bloquea variantes agotadas', async () => {
    const wrapper = track(
      mount(VariantQuickPickerModal, { props: { open: true, product: multiVariantProduct } }),
    );
    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios).toHaveLength(2);
    expect(radios[0]!.attributes('disabled')).toBeDefined();
    expect(wrapper.findAll('label')[0]!.text()).toContain('Agotado');
    expect(radios[1]!.attributes('disabled')).toBeUndefined();

    await radios[1]!.setValue(true);
    expect(wrapper.emitted('select')?.[0]).toEqual([multiVariantProduct.variants[1]]);
  });

  it('VisualCatalogPicker soporta búsqueda difusa, filtros AND categoría/subcategoría y paginación', async () => {
    setViewport(1024, 768);
    const wrapper = track(
      mount(VisualCatalogPicker, {
        props: {
          products: [simpleProduct, multiVariantProduct],
          categories,
          subcategories,
          pageSize: 1,
        },
      }),
    );
    expect(wrapper.text()).toContain('Mostrar más (1 restantes)');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar más'))!
      .trigger('click');
    expect(wrapper.text()).toContain('Pin Zorro');
    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');

    // Búsqueda difusa + sinónimo ("yavero dragon")
    await wrapper.get('input[type="search"]').setValue('yavero dragon');
    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');
    expect(wrapper.text()).not.toContain('Pin Zorro');

    // Limpiar y filtrar por categoría + subcategoría sin resultados
    await wrapper.get('button[aria-label="Limpiar búsqueda"]').trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Llaveros')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Gatos')!
      .trigger('click');
    expect(wrapper.text()).toContain(
      'Lo sentimos, el Periquito no encontró productos con los filtros actuales',
    );
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Limpiar filtros')!
      .trigger('click');

    // Expandir paginación tras limpiar filtros y completar flujo multi-variante
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Mostrar más'))!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Llavero Dragón Acrílico'))!
      .trigger('click');
    const blueOption = wrapper.findAll('input[type="radio"]')[1]!;
    await blueOption.setValue(true);
    expect(wrapper.emitted('select-variant')?.[0]).toEqual([
      multiVariantProduct,
      multiVariantProduct.variants[1],
    ]);

    // Toggle off de subcategoría, botón "Todas" y selección simple de 1 toque
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Llaveros')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Dragones')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Dragones')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Todas')!
      .trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))!
      .trigger('click');
    expect(wrapper.emitted('select-variant')?.[1]).toEqual([
      simpleProduct,
      simpleProduct.variants[0],
    ]);

    const nullPicker = track(
      mount(VariantQuickPickerModal, { props: { open: false, product: null } }),
    );
    expect(nullPicker.find('dialog').exists()).toBe(false);
  });

  it('resalta la tarjeta con color verde al agregar y muestra el badge numérico sin toast', async () => {
    vi.useFakeTimers();
    try {
      const wrapper = track(
        mount(VisualCatalogPicker, {
          props: {
            products: [simpleProduct, multiVariantProduct],
            categories,
            subcategories,
            selectedQuantityByVariantId: { 'var-simple': 3, 'var-blue': 2 },
          },
        }),
      );
      expect(wrapper.get('span[aria-label="Cantidad agregada: 3"]').text()).toBe('3');
      expect(wrapper.get('span[aria-label="Cantidad agregada: 2"]').text()).toBe('2');

      const simpleBtn = wrapper
        .findAll('button')
        .find((btn) => btn.text().includes('Pin Zorro'))!;
      await simpleBtn.trigger('click');
      expect(simpleBtn.classes()).toContain('border-status-ok');

      vi.advanceTimersByTime(380);
      await wrapper.vm.$nextTick();
      expect(simpleBtn.classes()).not.toContain('border-status-ok');
    } finally {
      vi.useRealTimers();
    }
  });

  it('en modo embedded usa TouchSelect para categorías, 2 columnas y PaginationBar', async () => {
    const wrapper = track(
      mount(VisualCatalogPicker, {
        props: {
          products: [simpleProduct, multiVariantProduct],
          categories,
          subcategories,
          embedded: true,
          pageSize: 1,
        },
      }),
    );

    expect(wrapper.findComponent({ name: 'TouchSelect' }).exists()).toBe(true);
    expect(wrapper.find('nav[aria-label="Paginación"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Página 1 de 2');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))!
      .trigger('click');
    expect(wrapper.text()).toContain('Página 2 de 2');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Anterior'))!
      .trigger('click');
    expect(wrapper.text()).toContain('Página 1 de 2');

    wrapper
      .findComponent({ name: 'TouchSelect' })
      .vm.$emit('update:modelValue', 'cat-pin');
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('Pin Zorro');
    expect(wrapper.find('nav[aria-label="Paginación"]').exists()).toBe(false);

    wrapper
      .findComponent({ name: 'TouchSelect' })
      .vm.$emit('update:modelValue', '__all__');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('nav[aria-label="Paginación"]').exists()).toBe(true);
  });

  it('en smartphone 360×800 agrupa categoría y subcategorías en selectores compactos sin chips y pagina con resumen', async () => {
    setViewport(360, 800);
    const wrapper = track(
      mount(VisualCatalogPicker, {
        props: {
          products: [simpleProduct, multiVariantProduct],
          categories,
          subcategories,
          paginationMode: 'pages',
          pageSize: 1,
        },
      }),
    );

    expect(wrapper.findComponent({ name: 'TouchSelect' }).exists()).toBe(true);
    expect(wrapper.text()).toContain('Mostrando 1–1 de 2');

    // Al elegir Llaveros aparece TouchMultiSelect al lado sin renderizar pila de chips
    wrapper
      .findComponent({ name: 'TouchSelect' })
      .vm.$emit('update:modelValue', 'cat-key');
    await wrapper.vm.$nextTick();
    expect(wrapper.findComponent({ name: 'TouchMultiSelect' }).exists()).toBe(true);
    expect(wrapper.find('fieldset').exists()).toBe(false);

    // Aplicar filtro múltiple de subcategorías desde TouchMultiSelect
    wrapper
      .findComponent({ name: 'TouchMultiSelect' })
      .vm.$emit('update:modelValue', ['sub-drag']);
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');
    expect(wrapper.text()).toContain('1 producto');

    // Limpiar filtros regresa a 2 resultados paginados
    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Limpiar filtros')!
      .trigger('click');
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain('Mostrando 1–1 de 2');

    // Al cambiar de página se actualiza el rango e invoca scrollIntoView
    const scrollSpy = vi.fn();
    wrapper.get('section[aria-label="Selector visual de productos"]').element.scrollIntoView =
      scrollSpy;
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))!
      .trigger('click');
    expect(wrapper.text()).toContain('Mostrando 2–2 de 2');
    expect(scrollSpy).toHaveBeenCalledOnce();
  });

  it('en tableta 1024×768 usa TouchMultiSelect cuando una categoría tiene más de 4 subcategorías', async () => {
    setViewport(1024, 768);
    const manySubs: Subcategory[] = Array.from({ length: 5 }, (_, idx) => ({
      id: `sub-m-${idx}`,
      sanityId: null,
      categoryId: 'cat-key',
      name: `Sub ${idx + 1}`,
      slug: `sub-${idx + 1}`,
      sortOrder: idx,
      updatedAt: NOW,
    }));
    const wrapper = track(
      mount(VisualCatalogPicker, {
        props: {
          products: [simpleProduct, multiVariantProduct],
          categories,
          subcategories: manySubs,
        },
      }),
    );

    await wrapper
      .findAll('button')
      .find((btn) => btn.text() === 'Llaveros')!
      .trigger('click');
    await wrapper.vm.$nextTick();
    expect(wrapper.findComponent({ name: 'TouchMultiSelect' }).exists()).toBe(true);
    expect(wrapper.text()).toContain('Filtrar subcategorías');
    expect(wrapper.html()).toContain('xl:grid-cols-3');
    expect(wrapper.html()).toContain('2xl:grid-cols-4');
  });

  it('en celular horizontal 800×360 compacta categoría y subcategorías en selectores táctiles', async () => {
    setViewport(800, 360);
    const wrapper = track(
      mount(VisualCatalogPicker, {
        props: {
          products: [simpleProduct, multiVariantProduct],
          categories,
          subcategories,
        },
      }),
    );

    expect(wrapper.findComponent({ name: 'TouchSelect' }).exists()).toBe(true);
    wrapper
      .findComponent({ name: 'TouchSelect' })
      .vm.$emit('update:modelValue', 'cat-key');
    await wrapper.vm.$nextTick();
    expect(wrapper.findComponent({ name: 'TouchMultiSelect' }).exists()).toBe(true);
    expect(wrapper.find('fieldset').exists()).toBe(false);
  });

  it('VariantQuickPickerModal no oculta la URL remota propia de la variante con la miniatura del padre', () => {
    const parentLocal = multiVariantProduct.localImagePath;
    const productWithOwnVariantRemote: ProductWithVariants = {
      ...multiVariantProduct,
      localImagePath: parentLocal,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/parent.jpg',
      variants: [
        {
          ...multiVariantProduct.variants[0]!,
          localImagePath: null,
          remoteImageUrl: 'https://cdn.sanity.io/images/d/p/variant-red-own.jpg',
        },
        {
          ...multiVariantProduct.variants[1]!,
          localImagePath: null,
          remoteImageUrl: null,
        },
      ],
    };

    const wrapper = track(
      mount(VariantQuickPickerModal, {
        props: { open: true, product: productWithOwnVariantRemote },
      }),
    );
    const thumbs = wrapper.findAllComponents({ name: 'CachedThumbnail' });
    expect(thumbs[0]?.props('src')).toBe('https://cdn.sanity.io/images/d/p/variant-red-own.jpg');
    expect(thumbs[0]?.props('fallbackSrc')).toBeNull();
    expect(thumbs[1]?.props('src')).toBe(parentLocal);
    expect(thumbs[1]?.props('fallbackSrc')).toBe('https://cdn.sanity.io/images/d/p/parent.jpg');
  });
});
