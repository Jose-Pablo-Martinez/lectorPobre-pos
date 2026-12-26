/**
 * @file CsvSyncView.spec.ts
 * @description Pruebas de componente de `CsvSyncView.vue` incluyendo **`SEC-04`**: payloads XSS
 * `<img src=x onerror=alert(1)>` en CSV renderizados exclusivamente como texto escapado sin `v-html`.
 * @satisfies RF-03, RF-04, RNF-05, RNF-08, RC-01
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CsvSyncView from '@/modules/csv-sync/views/CsvSyncView.vue';
import {
  type PosTestContext,
  setupPosTestServices,
} from '../../../factories/posTestAppServices';
import { setViewport } from '../../../factories/posViewTestHelpers';

let ctx: PosTestContext;
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

beforeEach(async () => {
  setActivePinia(createPinia());
  ctx = await setupPosTestServices();
});

afterEach(async () => {
  setViewport(originalWidth, originalHeight);
  await ctx.cleanup();
});

describe('CsvSyncView.vue — Dry-Run, filtros, paginación y defensa XSS [SEC-04]', () => {
  it('escapa payloads XSS como texto plano sin inyectar <img> y pagina filas del Dry-Run', async () => {
    setViewport(1024, 768);
    const xssPayload = '<img src=x onerror=alert(1)>';
    const rows = [
      'sanity_id,variant_key,sku,nombre,variante,categoria,stock,precio,activo',
      `san-xss,vk-1,XSS-1,"${xssPayload}",Única,Stickers,3,45.00,true`,
      ...Array.from(
        { length: 8 },
        (_, i) => `san-ok-${i},vk-${i},OK-${i},Sticker ${i},Única,Stickers,2,25.00,true`,
      ),
      'san-bad,vk-err,ERR-1,Fallo,Única,Stickers,-5,25.00,true',
    ].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'xss-batch.csv',
      content: rows,
      sizeBytes: rows.length,
    });

    const wrapper = mount(CsvSyncView);
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Seleccionar CSV'))
      ?.trigger('click');
    await flushPromises();

    // SEC-04: ningún <img> inyectado en el DOM y texto literal escapado visible
    expect(wrapper.findAll('img')).toHaveLength(0);
    expect(wrapper.text()).toContain(xssPayload);
    expect(wrapper.text()).toContain('Página 1 de 2');
    expect(wrapper.text()).not.toContain('revisar las promociones por categoría');

    // Filtrar por Errores y luego aplicar cambios válidos
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Errores')
      ?.trigger('click');
    expect(wrapper.text()).toContain('Fallo · Única');
    expect(wrapper.text()).toContain('Stock inválido');
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().trim() === 'Cambios')
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Aplicar cambios'))
      ?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Carga productos desde el catálogo web');
    expect(wrapper.text()).not.toContain('UTF-8 sin BOM');
    expect(wrapper.findAllComponents({ name: 'HelpTipButton' }).length).toBeGreaterThanOrEqual(3);
    expect(wrapper.text()).toContain('xss-batch.csv');
    expect(wrapper.text()).not.toContain('Err.:');
  });

  it('alterna pestañas Importar/Exportar en celular 360×800', async () => {
    setViewport(360, 800);
    const wrapper = mount(CsvSyncView);
    await flushPromises();
    expect(wrapper.text()).toContain('Importar archivo CSV');
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Exportar P6.5-C'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Variantes listas para exportar');
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Importar CSV'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Importar archivo CSV');

    // Ejercita handlers de CsvImportDryRunPanel (adoptCsvStock, delta note y discard) y CsvExportPanel
    const importPanel = wrapper.findComponent({ name: 'CsvImportDryRunPanel' });
    importPanel.vm.$emit('update:adoptCsvStock', false);
    importPanel.vm.$emit('update:createEntryNote', true);
    importPanel.vm.$emit('update:entryNoteNotes', 'Nota demo');
    importPanel.vm.$emit('discard');
    await flushPromises();

    // Carga un delta positivo para cubrir controles de Nota de Entrada ENT- en DOM
    await ctx.services.repos.products.createCategory({ name: 'Pines', slug: 'pines' }).then(
      async (cat) => {
        await ctx.services.repos.products.createProduct({
          name: 'Pin Test',
          categoryId: cat.id,
          stock: 2,
          priceCents: 5000,
          sku: 'PIN-T1',
        });
      },
    );
    const deltaCsv = 'sku,delta,motivo\nPIN-T1,+3,Reposición';
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'delta-test.csv',
      content: deltaCsv,
      sizeBytes: deltaCsv.length,
    });
    await importPanel.vm.$emit('pick-file');
    await flushPromises();
    expect(wrapper.text()).toContain('Generar nota de entrada ENT-');
    await wrapper.find('input[placeholder*="Reposición quincenal"]').setValue('Lote 2');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descartar'))
      ?.trigger('click');
    await flushPromises();

    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Exportar P6.5-C'))
      ?.trigger('click');
    await flushPromises();
    // Poblar 6 registros en sync_logs para paginar el historial (5 por página) y cubrir botón de exportación
    for (let i = 0; i < 6; i += 1) {
      await ctx.services.repos.sync.recordExportSyncLog({
        fileName: `log-${i}.csv`,
        exportedRowsCount: 1,
      });
    }
    const exportWrapper = mount(CsvSyncView, {
      props: {},
    });
    await flushPromises();
    await exportWrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Exportar P6.5-C'))
      ?.trigger('click');
    await flushPromises();
    const paginationBar = exportWrapper.findComponent({ name: 'PaginationBar' });
    expect(paginationBar.exists()).toBe(true);
    expect(exportWrapper.text()).toContain('Exportación · Catálogo web');
    expect(exportWrapper.text()).toContain('1 variante exportada');
    expect(exportWrapper.text()).not.toContain('Err.:');
    paginationBar.vm.$emit('update:currentPage', 2);
    await flushPromises();
    await ctx.services.repos.products.createCategory({ name: 'Stickers', slug: 'stickers' }).then(
      async (cat) => {
        await ctx.services.repos.products.createProduct({
          name: 'Sticker Web',
          categoryId: cat.id,
          productScope: 'web_sync',
          sanityId: 'san-exp-1',
          stock: 4,
          priceCents: 3500,
          sku: 'STK-WEB-1',
        });
      },
    );
    await exportWrapper.findComponent({ name: 'CsvExportPanel' }).vm.$emit('export');
    await flushPromises();
    await exportWrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Exportar CSV P6.5-C'))
      ?.trigger('click');
    await flushPromises();
    exportWrapper.unmount();
  });

  it('muestra aviso para revisar promociones cuando el Dry-Run detecta cambios de categoría', async () => {
    setViewport(1024, 768);
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Stickers',
      slug: 'stickers',
    });
    await ctx.services.repos.products.createProduct({
      name: 'Sticker Demo',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-cat-chg',
      sku: 'STK-CHG-1',
      stock: 5,
      priceCents: 2500,
    });

    const csv = [
      'sanity_id,variant_key,sku,nombre,categoria,stock,precio,activo',
      'san-cat-chg,,STK-CHG-1,Sticker Demo,Prints,5,25.00,true',
    ].join('\n');
    vi.spyOn(ctx.services.fileTransfer, 'pickCsvFile').mockResolvedValueOnce({
      name: 'cat-change.csv',
      content: csv,
      sizeBytes: csv.length,
    });

    const wrapper = mount(CsvSyncView);
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Seleccionar CSV'))
      ?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('revisar las promociones por categoría');
    expect(wrapper.text()).toContain('Se actualizará: categoría.');
    wrapper.unmount();
  });

  it('muestra ThumbnailCacheCard en desktop y móvil permitiendo descargar miniaturas pendientes', async () => {
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Pines',
      slug: 'pines',
    });
    await ctx.services.repos.products.createProduct({
      name: 'Pin Cola',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-ui-thumb',
      sku: 'PIN-UI-1',
      stock: 3,
      priceCents: 6000,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/pin-ui.png',
    });
    vi.spyOn(ctx.services.fileTransfer, 'cacheThumbnail').mockImplementation(
      async (cacheKey) => `lp-thumb:${cacheKey}`,
    );

    setViewport(360, 800);
    const mobileWrapper = mount(CsvSyncView);
    await flushPromises();
    expect(mobileWrapper.text()).toContain('Miniaturas offline');
    expect(mobileWrapper.text()).toContain('1 miniatura pendiente de descarga');
    await mobileWrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descargar miniaturas'))
      ?.trigger('click');
    await flushPromises();
    expect(mobileWrapper.text()).toContain('Miniaturas listas para uso sin conexión');
    expect(mobileWrapper.text()).toContain('1 miniatura descargada');
    mobileWrapper.unmount();

    setViewport(1024, 768);
    await ctx.services.repos.products.createProduct({
      name: 'Pin Dos',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-ui-thumb-2',
      sku: 'PIN-UI-2',
      stock: 1,
      priceCents: 4000,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/pin-ui-2.png',
    });
    await ctx.services.repos.products.createProduct({
      name: 'Pin Tres',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-ui-thumb-3',
      sku: 'PIN-UI-3',
      stock: 1,
      priceCents: 4500,
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/pin-ui-3.png',
    });
    const tabletWrapper = mount(CsvSyncView);
    await flushPromises();
    const card = tabletWrapper.findComponent({ name: 'ThumbnailCacheCard' });
    expect(card.exists()).toBe(true);
    expect(card.text()).toContain('2 miniaturas pendientes de descarga');
    card.vm.$emit('sync', false);
    await flushPromises();
    card.vm.$emit('copy-failures');
    card.vm.$emit('retry-item', {
      scope: 'parent',
      entityId: 'missing-id',
      displayName: 'Pin Dos',
      sku: null,
      remoteUrl: 'https://cdn.sanity.io/images/d/p/pin-ui-2.png',
      reason: 'timeout',
      retryable: true,
      detail: 'Timeout',
    });
    await flushPromises();
    await tabletWrapper.setProps({});
    tabletWrapper.unmount();
  });

  it('muestra lista paginada de fallos con botón Reintentar solo en errores de red y Copiar detalle', async () => {
    setViewport(360, 800);
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Stickers',
      slug: 'stickers',
    });
    const prod = await ctx.services.repos.products.createProduct({
      name: 'Sticker Fallos',
      categoryId: cat.id,
      productScope: 'web_sync',
      sanityId: 'san-fail-ui',
      remoteImageUrl: 'https://cdn.sanity.io/images/d/p/parent-404.png',
      variants: Array.from({ length: 5 }, (_, idx) => ({
        label: `Var ${idx + 1}`,
        isDefault: idx === 0,
        sanityVariantKey: `vk-${idx}`,
        sku: `FAIL-${idx}`,
        stock: 1,
        priceCents: 2500,
        remoteImageUrl: `https://cdn.sanity.io/images/d/p/var-${idx}.png`,
      })),
    });

    ctx.services.fileTransfer.cacheThumbnailDetailed = vi.fn(async (cacheKey: string) => {
      if (cacheKey.includes(prod.id)) {
        return {
          ok: false as const,
          reason: 'http_error' as const,
          retryable: false,
          httpStatus: 404,
          detail: 'La imagen no existe en el servidor (HTTP 404). Revisar la URL en el CSV.',
        };
      }
      return {
        ok: false as const,
        reason: 'timeout' as const,
        retryable: true,
        detail: 'La descarga tardó demasiado.',
      };
    });
    vi.spyOn(ctx.services.feedback, 'copyText').mockResolvedValue(true);

    const wrapper = mount(CsvSyncView);
    await flushPromises();
    expect(wrapper.text()).toContain('1 principales · 5 variantes');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descargar miniaturas'))
      ?.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Reintentar fallos de red (5)');
    expect(wrapper.text()).toContain('Detalle de fallos (6)');
    expect(wrapper.text()).toContain('Revisar CSV / imagen');
    expect(wrapper.text()).toContain('Error de red');
    expect(wrapper.text()).toContain('Página 1 de 2');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Copiar detalle'))
      ?.trigger('click');
    await flushPromises();

    // Avanza a página 2 y reintenta un fallo individual de red
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    await flushPromises();
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().trim() === 'Reintentar')
      ?.trigger('click');
    await flushPromises();
    wrapper.unmount();
  });

  it('muestra y acciona Descargar CSV de prueba únicamente cuando la base activa es demo', async () => {
    setViewport(1024, 768);
    const prodWrapper = mount(CsvSyncView);
    await flushPromises();
    expect(prodWrapper.text()).not.toContain('Descargar CSV de prueba');

    const { setAppServices } = await import('@/platform/appServices');
    const shareSpy = vi.spyOn(ctx.services.fileTransfer, 'saveAndShareCsv').mockResolvedValue();
    setAppServices({ ...ctx.services, dbMode: 'demo' });
    await flushPromises();

    expect(prodWrapper.text()).toContain(
      'Archivo de muestra con 2 actualizaciones y 1 producto nuevo para probar la vista previa.',
    );
    const demoCsvBtn = prodWrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Descargar CSV de prueba'));
    expect(demoCsvBtn?.exists()).toBe(true);
    await demoCsvBtn?.trigger('click');
    await flushPromises();
    expect(shareSpy).toHaveBeenCalledWith(
      'catalogo_prueba_demo.csv',
      expect.stringContaining('demo-san-01'),
    );
    prodWrapper.unmount();
  });
});
