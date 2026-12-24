/**
 * @file promotionsStore.spec.ts
 * @description Pruebas reales sobre SQLite 3FN para `promotionsStore`, helpers puros y
 * sincronización automática de promociones, descuentos de la casa, cortesía y Pago Mixto en `ticketsStore`.
 * @satisfies RF-32, RF-33, RF-34, RF-38, RNF-06, RNF-09
 */
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useCatalogStore } from '@/modules/pos/store/catalogStore';
import { usePromotionsStore } from '@/modules/pos/store/promotionsStore';
import { useTicketsStore } from '@/modules/pos/store/ticketsStore';
import {
  formatClabeGrouped,
  formatPaymentSummaryLabel,
  parseOptionalMxnCents,
} from '@/modules/pos/utils/checkoutHelpers';
import {
  createPromotionFormDraft,
  formatPromotionRuleSummary,
} from '@/modules/pos/utils/promotionFormHelpers';
import {
  buildSavePromotionInput,
  parsePercentInputToBps,
} from '@/modules/pos/utils/promotionPayloadBuilder';
import {
  buildCourtesyDiscountPayload,
  buildManualPromotionPayload,
  buildPromoCartLines,
  buildTicketPdfFilename,
} from '@/modules/pos/utils/ticketPromoHelpers';
import { clearToasts, useToast } from '@/shared/composables/useToast';
import { type PosTestContext, setupPosTestServices } from '../../../factories/posTestAppServices';

describe('promotionsStore + ticketsStore (promociones, descuentos, cortesía y Pago Mixto)', () => {
  let ctx: PosTestContext;

  beforeEach(async () => {
    setActivePinia(createPinia());
    clearToasts();
    ctx = await setupPosTestServices();
  });

  afterEach(async () => {
    clearToasts();
    await ctx.cleanup();
  });

  it('realiza CRUD de promociones locales, valida reglas inválidas y genera resúmenes legibles', async () => {
    const promosStore = usePromotionsStore();
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Stickers',
      slug: 'stickers',
    });

    const created = await promosStore.savePromotion({
      name: '3 stickers por $50',
      promoType: 'bundle_price',
      scopeType: 'category',
      minQty: 3,
      bundlePriceCents: 5000,
      isAutoApply: true,
      targets: [{ targetType: 'category', categoryId: cat.id }],
    });
    expect(created).not.toBeNull();
    expect(formatPromotionRuleSummary(created!)).toBe('3 × $50.00');
    expect(promosStore.activePromotions).toHaveLength(1);

    const buyXGetY = await promosStore.savePromotion({
      name: '3x2 general',
      promoType: 'buy_x_get_y',
      scopeType: 'all',
      buyQty: 3,
      payQty: 2,
      isAutoApply: false,
      targets: [],
    });
    expect(formatPromotionRuleSummary(buyXGetY!)).toBe('Compra 3, paga 2');
    expect(promosStore.manualPromotions).toHaveLength(1);

    const percentPromo = await promosStore.savePromotion({
      name: '15% en stickers',
      promoType: 'percent_off',
      scopeType: 'category',
      discountBps: 1500,
      isAutoApply: false,
      targets: [{ targetType: 'category', categoryId: cat.id }],
    });
    expect(formatPromotionRuleSummary(percentPromo!)).toBe('15 % de descuento');

    const fixedPromo = await promosStore.savePromotion({
      name: '$20 menos',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 2000,
      isAutoApply: false,
      targets: [],
    });
    expect(formatPromotionRuleSummary(fixedPromo!)).toBe('-$20.00');

    // Validación de regla inválida (0 < payQty < buyQty)
    const invalid = await promosStore.savePromotion({
      name: 'Regla mala',
      promoType: 'buy_x_get_y',
      scopeType: 'all',
      buyQty: 2,
      payQty: 3,
      targets: [],
    });
    expect(invalid).toBeNull();
    expect(promosStore.errorMessage).toContain('cantidad a pagar (Y) debe ser menor');

    // Toggle y eliminación con toasts específicos de activar/desactivar
    expect(await promosStore.togglePromotionActive(created!.id)).toBe(true);
    expect(promosStore.promotions.find((item) => item.id === created!.id)?.isActive).toBe(false);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Promoción desactivada');
    expect(await promosStore.togglePromotionActive(created!.id)).toBe(true);
    expect(promosStore.promotions.find((item) => item.id === created!.id)?.isActive).toBe(true);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Promoción activada');
    expect(await promosStore.deletePromotion(created!.id)).toBe(true);
    expect(promosStore.promotions.some((item) => item.id === created!.id)).toBe(false);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Promoción eliminada');

    // Helpers de formulario y cobro
    expect(parsePercentInputToBps('12.5')).toBe(1250);
    expect(parsePercentInputToBps('invalido')).toBeNull();
    expect(parseOptionalMxnCents('')).toBe(0);
    expect(parseOptionalMxnCents('125.5')).toBe(12550);
    expect(parseOptionalMxnCents('abc')).toBeNull();
    expect(formatClabeGrouped('012180012345678901')).toBe('012 180 01234567890 1');
    expect(formatClabeGrouped('12345')).toBe('12345');
    expect(buildTicketPdfFilename('LP-20261221-0009')).toBe('ticket-lp-20261221-0009.pdf');
    expect(formatPaymentSummaryLabel([])).toBe('Sin registro');
    expect(formatPaymentSummaryLabel([{ paymentMethodCode: 'cash' }])).toBe('Efectivo');
    expect(
      formatPaymentSummaryLabel([
        { paymentMethodCode: 'cash' },
        { paymentMethodCode: 'terminal' },
      ]),
    ).toBe('Pago mixto (2 métodos)');

    const draft = createPromotionFormDraft(fixedPromo);
    const built = buildSavePromotionInput({
      ...draft,
      name: 'Actualizada',
      startsDate: '2026-12-01',
      endsDate: '2026-12-31',
    });
    expect(built.discountCents).toBe(2000);
    expect(built.startsAt).toBe('2026-12-01T00:00:00.000Z');
    expect(() =>
      buildSavePromotionInput({ ...draft, promoType: 'percent_off', discountPercent: '' }),
    ).toThrow('Falta capturar Porcentaje (%)');
    expect(() =>
      buildSavePromotionInput({ ...draft, scopeType: 'category', targetId: '' }),
    ).not.toThrow();
    expect(
      buildSavePromotionInput({ ...draft, scopeType: 'category', targetId: '' }).targets,
    ).toEqual([]);
    expect(() =>
      buildSavePromotionInput({ ...draft, minSubtotalMxn: 'abc' }),
    ).toThrow('no es válido');
    expect(() => buildSavePromotionInput({ ...draft, priority: '10000' })).toThrow('9999');
    expect(() =>
      buildSavePromotionInput({ ...draft, priority: '999999999999999999999' }),
    ).toThrow('entero válido');
  });

  it('sincroniza 3x$50 automático, aplica descuento de la casa/manual, poda desbordes y confirma Pago Mixto y PDF', async () => {
    const cat = await ctx.services.repos.products.createCategory({
      name: 'Stickers',
      slug: 'stickers',
    });
    const sticker = await ctx.services.repos.products.createProduct({
      name: 'Sticker Ajolote',
      categoryId: cat.id,
      stock: 10,
      priceCents: 2000,
      costCents: 500,
      sku: 'STK-AJO',
    });
    const stickerVarId = sticker.variants[0]!.id;

    const promosStore = usePromotionsStore();
    const catalogStore = useCatalogStore();
    const ticketsStore = useTicketsStore();

    await promosStore.savePromotion({
      name: '3 stickers por $50',
      promoType: 'bundle_price',
      scopeType: 'category',
      minQty: 3,
      bundlePriceCents: 5000,
      isAutoApply: true,
      targets: [{ targetType: 'category', categoryId: cat.id }],
    });
    const manualPromo = await promosStore.savePromotion({
      name: 'Bono bazar $5',
      promoType: 'fixed_amount_off',
      scopeType: 'all',
      discountCents: 500,
      isAutoApply: false,
      targets: [],
    });

    await catalogStore.loadCatalog();
    await ticketsStore.initializeSessionDrafts();

    // 3 stickers × $20 = $60 -> con promo automática 3×$50 => -$10, total $50
    await ticketsStore.updateItemQuantity(stickerVarId, 3);
    expect(ticketsStore.activeTicket?.totals.subtotalCents).toBe(6000);
    expect(ticketsStore.activeTicket?.totals.discountCents).toBe(1000);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(5000);

    // Aplicar promo manual (-$5) => total $45
    expect(await ticketsStore.applyManualPromotion(manualPromo!.id)).toBe(true);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(4500);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Promoción aplicada');

    // Aplicar descuento de la casa fijo de $5 => total $40
    expect(
      await ticketsStore.applyHouseDiscount({
        mode: 'fixed_cents',
        value: 500,
        reason: 'Amigo',
      }),
    ).toBe(true);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(4000);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Descuento aplicado');

    // Quitar el descuento de la casa
    const houseRow = ticketsStore.activeTicket!.discounts.find(
      (d) => d.sourceType === 'house_discount',
    )!;
    expect(await ticketsStore.removeDiscount(houseRow.id)).toBe(true);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(4500);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Descuento quitado');

    // Si baja a 1 pieza ($20) la promo 3×$50 desaparece automáticamente
    await ticketsStore.updateItemQuantity(stickerVarId, 1);
    expect(ticketsStore.activeTicket?.totals.discountCents).toBe(500);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(1500);

    // Volver a subir a 5 piezas ($100) y confirmar Pago Mixto ($60 Efectivo + $25 Terminal)
    await ticketsStore.updateItemQuantity(stickerVarId, 5);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(8500);
    const confirmed = await ticketsStore.confirmActiveTicket([
      { paymentMethodCode: 'cash', amountCents: 6000 },
      { paymentMethodCode: 'terminal', amountCents: 2500 },
    ]);
    expect(confirmed).not.toBeNull();
    expect(confirmed?.payments).toHaveLength(2);
    expect(ctx.haptics).toContain('medium');
    expect(useToast().toasts.value.at(-1)?.message).toBe('Venta registrada');

    // Compartir Ticket PDF real (%PDF-1.4)
    expect(await ticketsStore.shareTicketPdf(confirmed!)).toBe(true);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Comprobante PDF generado');
    expect(ctx.sharedBinaries).toHaveLength(1);
    expect(new TextDecoder().decode(ctx.sharedBinaries[0]!.bytes.slice(0, 8))).toContain(
      '%PDF-1.4',
    );

    // Nuevo borrador en cortesía 100 % => total $0.00 y confirmación con 1 tramo de $0
    await ticketsStore.addVariantToActiveTicket(stickerVarId, 1);
    expect(await ticketsStore.applyCourtesy('Regalo estudio')).toBe(true);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Cortesía aplicada');
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(0);
    // Ya en $0.00 no permite aplicar otra cortesía
    expect(await ticketsStore.applyCourtesy('Repetida')).toBe(false);
    // Confirmar con pago inválido dispara error controlado
    expect(
      await ticketsStore.confirmActiveTicket([{ paymentMethodCode: 'cash', amountCents: 100 }]),
    ).toBeNull();
    const courtesySale = await ticketsStore.confirmActiveTicket([
      { paymentMethodCode: 'cash', amountCents: 0 },
    ]);
    expect(courtesySale?.totals.grossTotalCents).toBe(0);

    // Poda automática de descuento manual si se reduce la cantidad por debajo del descuento
    // (quedan 4 piezas reales en SQLite tras las 6 vendidas previamente: 4 × $20 = $80)
    await ticketsStore.updateItemQuantity(stickerVarId, 4);
    expect(await ticketsStore.applyHouseDiscount({ mode: 'fixed_cents', value: 5000 })).toBe(true);
    expect(ticketsStore.activeTicket?.totals.discountCents).toBeGreaterThanOrEqual(5000);
    await ticketsStore.updateItemQuantity(stickerVarId, 1);
    expect(ticketsStore.activeTicket?.totals.grossTotalCents).toBe(2000);

    // Ramas defensivas de helpers y stores sin mocks críticos
    expect(buildPromoCartLines(ticketsStore.activeTicket!.items, () => null)).toEqual([]);
    expect(() => buildCourtesyDiscountPayload('t1', 0)).toThrow();
    expect(() => buildManualPromotionPayload('t1', manualPromo!, [], 1000)).toThrow();
    expect(
      await ticketsStore.shareTicketPdf({
        ...courtesySale!,
        items: [],
      }),
    ).toBe(false);

    expect(
      formatPromotionRuleSummary({
        ...manualPromo!,
        promoType: 'combo',
        scopeType: 'combo',
        bundlePriceCents: 12000,
        discountCents: null,
        discountBps: null,
      }),
    ).toBe('Combo · $120.00');
    expect(
      formatPromotionRuleSummary({
        ...manualPromo!,
        promoType: 'combo',
        scopeType: 'combo',
        bundlePriceCents: null,
        discountCents: 1500,
        discountBps: null,
      }),
    ).toBe('Combo · -$15.00');
    expect(
      formatPromotionRuleSummary({
        ...manualPromo!,
        promoType: 'combo',
        scopeType: 'combo',
        bundlePriceCents: null,
        discountCents: null,
        discountBps: 1000,
      }),
    ).toBe('Combo · 10 %');

    expect(await promosStore.togglePromotionActive('missing-id')).toBe(false);
    expect(await promosStore.deletePromotion('missing-id')).toBe(false);
    expect(await ticketsStore.clearActiveTicket()).toBe(true);
    expect(useToast().toasts.value.at(-1)?.message).toBe('Ticket vaciado');
    ticketsStore.reset();
    expect(await ticketsStore.applyHouseDiscount({ mode: 'fixed_cents', value: 100 })).toBe(false);
    expect(await ticketsStore.applyManualPromotion(manualPromo!.id)).toBe(false);
    expect(await ticketsStore.applyCourtesy()).toBe(false);
    expect(await ticketsStore.removeDiscount('missing')).toBe(false);
    expect(await ticketsStore.confirmActiveTicket([])).toBeNull();
    promosStore.reset();
    expect(promosStore.promotions).toEqual([]);
    expect(promosStore.loaded).toBe(false);
  });
});
