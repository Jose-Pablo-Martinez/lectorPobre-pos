/**
 * @file CachedThumbnail.spec.ts
 * @description Pruebas de componente de `CachedThumbnail.vue`: secuencia `src` → `fallbackSrc` →
 * `<Package>` ante fallo de carga, hidratación fría asíncrona (`lp-thumb:`) y liberación de `blob:`.
 * @satisfies RF-07, RNF-03, RC-02
 */
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CachedThumbnail from '@/shared/components/CachedThumbnail.vue';
import { setAppServices, resetAppServices } from '@/platform/appServices';
import { resolveLocalMediaUrlAsync } from '@/shared/utils/mediaUrl';
import { TOAST_MESSAGES } from '@/shared/utils/toastMessages';
import { setupPosTestServices } from '../../factories/posTestAppServices';

describe('CachedThumbnail.vue — fallbackSrc e hidratación asíncrona offline', () => {
  afterEach(() => {
    resetAppServices();
    vi.restoreAllMocks();
  });

  it('usa fallbackSrc si falla la imagen local y muestra icono Package cuando ambos fallan', async () => {
    const wrapper = mount(CachedThumbnail, {
      props: {
        src: 'file:///missing/local.jpg',
        fallbackSrc: 'https://cdn.sanity.io/images/demo/prod/ok.jpg',
        alt: 'Pin Zorro',
      },
    });
    await flushPromises();

    const img = wrapper.get('img');
    expect(img.attributes('src')).toBe('file:///missing/local.jpg');

    await img.trigger('error');
    expect(wrapper.get('img').attributes('src')).toBe(
      'https://cdn.sanity.io/images/demo/prod/ok.jpg',
    );

    await wrapper.get('img').trigger('error');
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('svg').exists()).toBe(true);
    wrapper.unmount();
  });

  it('hidrata lp-thumb: con resolveDisplayUrlAsync y cae a fallbackSrc cuando no existe', async () => {
    const ctx = await setupPosTestServices();
    try {
      const resolveAsync = vi
        .fn()
        .mockResolvedValueOnce('blob:hydrated-1')
        .mockResolvedValueOnce(null);
      setAppServices({
        ...ctx.services,
        fileTransfer: {
          ...ctx.services.fileTransfer,
          resolveDisplayUrl: (path) => (path.startsWith('lp-thumb:') ? '' : path),
          resolveDisplayUrlAsync: resolveAsync,
        },
      });

      const wrapper = mount(CachedThumbnail, {
        props: {
          src: 'lp-thumb:parent_1_aaaa1111',
          fallbackSrc: 'https://cdn.sanity.io/images/demo/prod/remote.jpg',
          alt: 'Sticker',
        },
      });
      await flushPromises();
      expect(wrapper.get('img').attributes('src')).toBe('blob:hydrated-1');

      await wrapper.setProps({ src: 'lp-thumb:parent_missing' });
      await flushPromises();
      expect(wrapper.get('img').attributes('src')).toBe(
        'https://cdn.sanity.io/images/demo/prod/remote.jpg',
      );
      wrapper.unmount();
    } finally {
      await ctx.cleanup();
    }
  });

  it('revoca objectURL al desmontar o cambiar src cuando revokeOnUnmount es true', async () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const wrapper = mount(CachedThumbnail, {
      props: {
        src: 'blob:thumb-old',
        alt: 'Llavero',
        revokeOnUnmount: true,
      },
    });
    await flushPromises();
    await wrapper.setProps({ src: 'blob:thumb-new' });
    expect(revokeSpy).toHaveBeenCalledWith('blob:thumb-old');
    wrapper.unmount();
    expect(revokeSpy).toHaveBeenCalledWith('blob:thumb-new');
  });

  it('resuelve mediaUrlAsync sin AppServices, vacío y sin método async en el adaptador y formatea mensajes', async () => {
    expect(await resolveLocalMediaUrlAsync('   ')).toBeNull();
    expect(await resolveLocalMediaUrlAsync('https://cdn.sanity.io/a.png')).toBe(
      'https://cdn.sanity.io/a.png',
    );

    const ctx = await setupPosTestServices();
    try {
      setAppServices({
        ...ctx.services,
        fileTransfer: {
          ...ctx.services.fileTransfer,
          resolveDisplayUrlAsync: undefined,
          resolveDisplayUrl: (path) => (path === 'missing' ? '' : `resolved:${path}`),
        },
      });
      expect(await resolveLocalMediaUrlAsync('file:///a.jpg')).toBe('resolved:file:///a.jpg');
      expect(await resolveLocalMediaUrlAsync('missing')).toBeNull();
    } finally {
      await ctx.cleanup();
    }

    expect(TOAST_MESSAGES.thumbnailsSyncResult(1, 0)).toBe('1 miniatura descargada');
    expect(TOAST_MESSAGES.thumbnailsSyncResult(3, 0)).toBe('3 miniaturas descargadas');
    expect(TOAST_MESSAGES.thumbnailsSyncResult(2, 1)).toBe('2 descargadas · 1 con fallo');
    expect(TOAST_MESSAGES.thumbnailsSyncResult(2, 1, { allOffline: true })).toBe(
      '2 descargadas · 1 con fallo (sin red)',
    );
    expect(TOAST_MESSAGES.thumbnailsSyncResult(0, 1)).toBe(
      'No fue posible descargar 1 miniatura',
    );
    expect(TOAST_MESSAGES.thumbnailsSyncResult(0, 2)).toBe(
      'No fue posible descargar 2 miniaturas',
    );
    expect(TOAST_MESSAGES.thumbnailsSyncResult(0, 2, { allOffline: true })).toBe(
      'Sin conexión para descargar miniaturas',
    );
    expect(TOAST_MESSAGES.entryItemAdded('Pin', 2)).toBe('Pin agregado (2 en la nota)');
    expect(TOAST_MESSAGES.tempCacheCleared(0)).toBe('Sin archivos temporales por limpiar');
    expect(TOAST_MESSAGES.tempCacheCleared(1)).toBe('1 archivo temporal eliminado');
    expect(TOAST_MESSAGES.tempCacheCleared(3)).toBe('3 archivos temporales eliminados');
  });
});
