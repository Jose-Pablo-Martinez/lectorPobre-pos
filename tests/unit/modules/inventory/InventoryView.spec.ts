/**
 * @file InventoryView.spec.ts
 * @description Prueba integral de `InventoryView.vue` sobre SQLite 3FN real (`setupPosTestServices`
 * + `seedSamplePosCatalog`): filtros combinados, estado vacío del Periquito, alta/edición,
 * ajuste + Kardex, pestaña `Entradas` (`ENT-` detalle + PDF) y `StockPdfExportModal` (`RF-39`).
 * @satisfies RF-01, RF-02, RF-05, RF-06, RF-28, RF-31, RF-39
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import InventoryView from '@/modules/inventory/views/InventoryView.vue';
import {
  type PosTestContext,
  seedSamplePosCatalog,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';

let ctx: PosTestContext;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices();
  await seedSamplePosCatalog(ctx.services);
});

afterEach(async () => {
  await ctx.cleanup();
});

describe('InventoryView.vue — Flujos reales de catálogo, entradas y PDF RF-39', () => {
  it('filtra por búsqueda difusa, categoría, subcategoría, estado e inactivos y limpia filtros', async () => {
    const cats = await ctx.services.repos.products.listCategories();
    const withParentImg = await ctx.services.repos.products.createProduct({
      name: 'Pin Foto Padre',
      categoryId: cats[0]!.id,
      productScope: 'web_sync',
      sanityId: 'san-parent-img',
      stock: 2,
      priceCents: 4000,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/parent-only.jpg',
    });
    await ctx.services.repos.products.updateProduct(withParentImg.id, {
      localImagePath: 'https://example.invalid/parent-local.jpg',
    });
    const wrapper = mount(InventoryView);
    await flushPromises();

    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');
    expect(wrapper.text()).toContain('Pin Zorro');

    // Verificar cabecera apilable en móvil para evitar truncamiento de título y badges
    const productCard = wrapper.findComponent({ name: 'InventoryProductCard' });
    const headerRow = productCard.find('article > div');
    expect(headerRow.classes()).toContain('flex-col');
    const titleHeading = productCard.find('h3');
    expect(titleHeading.classes()).toContain('line-clamp-2');
    expect(titleHeading.classes()).not.toContain('truncate');
    const scopeBadge = productCard
      .findAll('span')
      .find((span) => span.text().trim() === 'Solo POS' || span.text().trim() === 'Web');
    expect(scopeBadge?.classes()).toContain('whitespace-nowrap');
    // Producto multi-variante renderiza miniatura propia por variante dentro de <li>
    const variantThumbnails = productCard
      .findAll('ul li')
      .flatMap((row) => row.findAllComponents({ name: 'CachedThumbnail' }));
    expect(variantThumbnails.length).toBeGreaterThanOrEqual(2);
    expect(productCard.find('button[aria-label^="Editar "]').exists()).toBe(true);
    expect(productCard.find('button[aria-label^="Eliminar "]').exists()).toBe(true);

    const searchInput = wrapper.find('input[type="search"]');
    await searchInput.setValue('zzznocoincide');
    expect(wrapper.text()).toContain(
      'Lo sentimos, el Periquito no encontró productos con los filtros actuales',
    );
    await wrapper.find('button[aria-label="Limpiar búsqueda"]').trigger('click');
    expect(wrapper.text()).toContain('Pin Zorro');

    // Filtrar por categoría vía TouchSelect y luego chip real de subcategoría
    const filtersBar = wrapper.findComponent({ name: 'InventoryFiltersBar' });
    const cat = await ctx.services.repos.products.listCategories();
    const keychains = cat.find((item) => item.slug === 'llaveros')!;
    const selects = filtersBar.findAllComponents({ name: 'TouchSelect' });
    selects[0]?.vm.$emit('update:modelValue', keychains.id);
    await flushPromises();

    // Pulsar chip real de subcategoría para filtrar y desactivarlo después
    const dragonChip = filtersBar
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Dragones');
    await dragonChip?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');
    expect(wrapper.text()).not.toContain('Pin Zorro');
    await dragonChip?.trigger('click');
    await flushPromises();

    // Cambiar selects de existencias (sobre catálogo no vacío) y luego origen
    selects[1]?.vm.$emit('update:modelValue', 'out_of_stock');
    await flushPromises();
    expect(wrapper.text()).toContain('Llavero Dragón Acrílico');
    selects[2]?.vm.$emit('update:modelValue', 'web_sync');
    await flushPromises();
    expect(wrapper.text()).toContain('Periquito');

    // No duplicar botón "Limpiar filtros" en estado vacío (solo el de InventoryFiltersBar)
    const allClearButtons = wrapper
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Limpiar filtros');
    expect(allClearButtons).toHaveLength(1);
    await allClearButtons[0]?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Pin Zorro');

    // Cambiar switch real de mostrar inactivos
    await filtersBar.find('input[type="checkbox"]').setValue(false);
    await flushPromises();
    expect(wrapper.text()).toContain('Pin Zorro');

    // Alternar a pestaña Entradas vacía: header muestra el único botón "Nueva entrada"
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Entradas')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Sin notas de entrada registradas');
    const entryButtons = wrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Nueva entrada'));
    expect(entryButtons).toHaveLength(1);
    await entryButtons[0]?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    await flushPromises();

    // Volver a pestaña Catálogo
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Catálogo')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Pin Zorro');
  });

  it('crea y edita producto, ajusta existencias, abre Kardex y exporta PDF filtrado RF-39', async () => {
    const wrapper = mount(InventoryView);
    await flushPromises();

    // Crear producto nuevo desde UI (incluye costo de producción obligatorio)
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nuevo producto'))
      ?.trigger('click');
    await flushPromises();
    await wrapper.find('input[placeholder="Ej. Llavero Dragón Acrílico"]').setValue('Print Gato');
    const createDecimals = wrapper.findAll('input[inputmode="decimal"]');
    await createDecimals[0]?.setValue('140.00');
    await createDecimals[1]?.setValue('45.00');
    await wrapper.find('input[placeholder="0"]').setValue('5');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('Print Gato');

    // Editar producto
    await wrapper.find('button[aria-label="Editar Print Gato"]').trigger('click');
    await flushPromises();
    await wrapper.find('input[placeholder="Ej. Llavero Dragón Acrílico"]').setValue('Print Gato Pro');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(wrapper.text()).toContain('Print Gato Pro');

    // Modificar piezas desde tarjeta (botón renombrado a "Piezas")
    await wrapper.find('button[aria-label*="Modificar piezas de Pin Zorro"]').trigger('click');
    await flushPromises();
    await wrapper.find('textarea[placeholder*="Reposición"]').setValue('Reposición bazar');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    // Ver historial (botón renombrado a "Historial")
    await wrapper.find('button[aria-label*="Ver historial de Pin Zorro"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Reposición bazar');
    await wrapper
      .findAll('button[aria-label="Cerrar"]')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Exportar PDF (RF-39): exportar todo el catálogo activo con costos incluidos
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Exportar PDF'))
      ?.trigger('click');
    await flushPromises();
    const pdfModal = wrapper.findComponent({ name: 'StockPdfExportModal' });
    await pdfModal.find('input[type="checkbox"]').setValue(true);
    await pdfModal.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^inventario-stock-/);

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Exportar PDF'))
      ?.trigger('click');
    await flushPromises();
    await pdfModal
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Exportar PDF'))
      ?.trigger('click');
    await flushPromises();
    await pdfModal.find('input[type="radio"][value="filtered"]').setValue(true);
    await pdfModal.find('input[type="checkbox"]').setValue(true);
    await pdfModal.find('form').trigger('submit.prevent');
    await flushPromises();
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^inventario-stock-/);

    // Probar cierre de StockAdjustModal
    await wrapper.find('button[aria-label*="Modificar piezas de Pin Zorro"]').trigger('click');
    await flushPromises();
    await wrapper.findComponent({ name: 'StockAdjustModal' }).vm.$emit('close');
    await flushPromises();
  });

  it('crea nota de entrada ENT-, valida vacía, quita renglón, ve detalle y comparte PDF', async () => {
    const wrapper = mount(InventoryView);
    await flushPromises();

    // Cambiar primero a pestaña Entradas (acción contextual) y abrir Nueva entrada
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Entradas')
      ?.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva entrada'))
      ?.trigger('click');
    await flushPromises();

    // Validar envío vacío primero
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar entrada'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Falta agregar al menos una pieza');

    // Agregar y quitar artículo
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'))
      ?.trigger('click');
    await flushPromises();
    await wrapper.find('button[aria-label="Quitar Pin Zorro"]').trigger('click');
    await flushPromises();

    // Agregar de nuevo dos veces, usar botón "Ver lista" y verificar vista previa Actual → Nuevo (+2)
    const pickPin = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Pin Zorro'));
    await pickPin?.trigger('click');
    await pickPin?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Ver lista'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Actual: 2 → Nuevo:');
    expect(wrapper.text()).toContain('4 (+2)');
    await wrapper.find('textarea[placeholder*="Lote bazar"]').setValue('Entrega taller');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Registrar entrada'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('ENT-');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();
    expect(ctx.sharedBinaries[0]?.filename).toMatch(/^entrada-ent-/);

    await wrapper
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Pestaña Entradas: compartir PDF directo, ver detalle, cerrar detalle y filtrar por origen/fechas
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Entradas')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Entrega taller');

    const notesView = wrapper.findComponent({ name: 'InventoryNotesReportView' });
    await notesView
      .findAll('button')
      .find((btn) => btn.text().includes('Compartir PDF'))
      ?.trigger('click');
    await flushPromises();

    await notesView
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Ver detalle')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Pin Zorro');

    await wrapper
      .findAll('button')
      .filter((btn) => btn.text().includes('Compartir PDF'))
      .at(-1)
      ?.trigger('click');
    await flushPromises();
    await notesView
      .findAll('button')
      .filter((btn) => btn.text().trim() === 'Cerrar')
      .at(-1)
      ?.trigger('click');
    await flushPromises();

    // Filtrar notas por origen, comprobar estado vacío y limpiar filtros
    const sourceSelect = notesView.findComponent({ name: 'TouchSelect' });
    sourceSelect.vm.$emit('update:modelValue', 'csv_delta');
    await flushPromises();
    expect(wrapper.text()).toContain('Sin notas de entrada registradas');
    await notesView
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Limpiar filtros')
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Entrega taller');

    sourceSelect.vm.$emit('update:modelValue', 'manual');
    await flushPromises();
    notesView.findComponent({ name: 'DateRangePicker' }).vm.$emit('update:range', {
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    });
    await flushPromises();

    expect(ctx.sharedBinaries.length).toBeGreaterThanOrEqual(3);
  });

  it('impide superar el tope máximo de inventario (99,999) desde Nota de Entrada', async () => {
    const cats = await ctx.services.repos.products.listCategories();
    await ctx.services.repos.products.createProduct({
      name: 'Sticker Tope',
      categoryId: cats[0]!.id,
      stock: 99_999,
      priceCents: 2500,
    });

    const wrapper = mount(InventoryView);
    await flushPromises();
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Entradas')
      ?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Nueva entrada'))
      ?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Sticker Tope'))
      ?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('99,999');
  });

  it('permite eliminar un producto desde la tarjeta y desde edición con confirmación sostenida 2s', async () => {
    const cats = await ctx.services.repos.products.listCategories();
    const removable = await ctx.services.repos.products.createProduct({
      name: 'Pin Borrable',
      categoryId: cats[0]!.id,
      stock: 4,
      priceCents: 3500,
    });
    const wrapper = mount(InventoryView);
    await flushPromises();

    // Flujo 1: abrir eliminación desde ProductFormSheet (cierra formulario sin apilar sheets)
    await wrapper.find('button[aria-label="Editar Pin Borrable"]').trigger('click');
    await flushPromises();
    const formSheet = wrapper.findComponent({ name: 'ProductFormSheet' });
    expect(formSheet.props('open')).toBe(true);
    await formSheet
      .findAll('button')
      .find((btn) => btn.text().includes('Eliminar producto'))
      ?.trigger('click');
    await flushPromises();
    expect(formSheet.props('open')).toBe(false);

    const deleteModal = wrapper.findComponent({ name: 'DeleteProductModal' });
    expect(deleteModal.props('open')).toBe(true);
    await deleteModal
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Cancelar')
      ?.trigger('click');
    await flushPromises();
    expect(deleteModal.props('open')).toBe(false);

    // Flujo 2: eliminar desde tarjeta y confirmar mediante HoldConfirmButton sostenido 2 s
    await wrapper.find('button[aria-label="Eliminar Pin Borrable"]').trigger('click');
    await flushPromises();
    expect(deleteModal.props('open')).toBe(true);
    deleteModal.findComponent({ name: 'HoldConfirmButton' }).vm.$emit('confirm');
    await flushPromises();
    expect(await ctx.services.repos.products.getProductById(removable.id)).toBeNull();

    // Cubre evento close del BottomSheet interno
    await wrapper.find('button[aria-label="Eliminar Pin Zorro"]').trigger('click').catch(() => {});
    deleteModal.findComponent({ name: 'BottomSheet' }).vm.$emit('close');
    await flushPromises();
    expect(deleteModal.props('open')).toBe(false);
  });
});
