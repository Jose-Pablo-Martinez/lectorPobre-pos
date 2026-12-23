/**
 * @file ArchivedSessionsView.spec.ts
 * @description Pruebas de `ArchivedSessionsView.vue`: paginación, navegación Maestro ↔ Detalle,
 * confirmación simple si expiró la retención y doble confirmación obligatoria `< 60 días` (`RF-23`).
 * @satisfies RF-21, RF-22, RF-23, RC-01, RC-03
 */
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { WorkSession } from '@/core/domain';
import ArchivedSessionsView from '@/modules/sessions/components/ArchivedSessionsView.vue';
import type { ArchivedSessionHydratedDetail } from '@/modules/sessions/store/sessionStore';
import { setViewport } from '../../../factories/posViewTestHelpers';

const NOW = '2026-12-23T12:00:00.000Z';
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

afterEach(() => {
  setViewport(originalWidth, originalHeight);
});

function makeClosedSession(id: string, name: string, expiresAt: string): WorkSession {
  return {
    id,
    name,
    sessionType: 'bazar',
    location: 'Mérida',
    openingCashFloatCents: 20000,
    status: 'closed',
    startedAt: '2026-10-01T10:00:00.000Z',
    closedAt: '2026-10-01T18:00:00.000Z',
    retentionExpiresAt: expiresAt,
    notes: null,
  };
}

describe('ArchivedSessionsView.vue', () => {
  it('exige doble confirmación si la retención sigue vigente y simple si ya expiró', async () => {
    setViewport(1024, 768);
    const activeRetention = makeClosedSession('s-1', 'Bazar Reciente', '2027-02-01T12:00:00.000Z');
    const expiredRetention = makeClosedSession('s-2', 'Bazar Antiguo', '2026-11-01T12:00:00.000Z');
    const detail: ArchivedSessionHydratedDetail = {
      session: activeRetention,
      cut: {
        id: 'cut-1',
        sessionId: 's-1',
        openingCashFloatCents: 20000,
        physicalCashGrossCents: 15000,
        expectedPhysicalCashCents: 35000,
        countedPhysicalCashCents: 35000,
        cashDiscrepancyCents: 0,
        totalAllMethodsGrossCents: 25000,
        totalDiscountCents: 0,
        totalCommissionCents: 500,
        totalProductionCostCents: 8000,
        netProfitCents: 16500,
        confirmedTicketsCount: 2,
        cancelledTicketsCount: 0,
        createdAt: '2026-10-01T18:00:00.000Z',
      },
      breakdowns: [
        { cutId: 'cut-1', paymentMethodCode: 'cash', grossCents: 15000, commissionCents: 0, netCents: 15000, ticketsCount: 1 },
      ],
      tickets: [],
    };

    const wrapper = mount(ArchivedSessionsView, {
      props: {
        sessions: [activeRetention, expiredRetention],
        selectedDetail: detail,
        nowIso: NOW,
      },
    });

    // En Split View selecciona automáticamente el primer corte si no hay detalle
    await wrapper.setProps({ selectedDetail: null });
    await flushPromises();
    expect(wrapper.emitted('select-session')?.[0]).toEqual(['s-1']);

    // Filtro por búsqueda y por tipo de evento
    await wrapper.find('input[placeholder*="nombre o ubicación"]').setValue('Antiguo');
    expect(wrapper.text()).toContain('Bazar Antiguo');
    expect(wrapper.text()).not.toContain('Bazar Reciente');
    await wrapper.get('button[aria-label="Limpiar búsqueda de historial"]').trigger('click');
    wrapper.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'filey');
    await flushPromises();
    expect(wrapper.text()).toContain('Sin cortes que coincidan con los filtros');
    wrapper.findComponent({ name: 'TouchSelect' }).vm.$emit('update:modelValue', 'all');
    await flushPromises();
    await wrapper.setProps({ selectedDetail: detail });

    // Sesión dentro de 60 días -> doble confirmación obligatoria
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Eliminar sesión'))
      ?.trigger('click');
    await flushPromises();
    const confirmModal = wrapper.findComponent({ name: 'ConfirmModal' });
    expect(confirmModal.props('requireDoubleConfirm')).toBe(true);
    expect(confirmModal.props('title')).toContain('Bazar Reciente');
    expect(confirmModal.props('title')).not.toContain('&quot;');

    await confirmModal.find('input[type="checkbox"]').setValue(true);
    await confirmModal
      .findAll('button')
      .filter((btn) => btn.text().includes('Eliminar sesión'))
      .at(-1)
      ?.trigger('click');
    expect(wrapper.emitted('purge')?.[0]).toEqual(['s-1']);

    // Sesión expirada -> confirmación simple
    await wrapper.setProps({ selectedDetail: { ...detail, session: expiredRetention } });
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Eliminar sesión'))
      ?.trigger('click');
    await flushPromises();
    expect(confirmModal.props('requireDoubleConfirm')).toBe(false);
    await confirmModal
      .findAll('button')
      .filter((btn) => btn.text().includes('Eliminar sesión'))
      .at(-1)
      ?.trigger('click');
    expect(wrapper.emitted('purge')?.[1]).toEqual(['s-2']);
  });

  it('usa navegación Maestro-Detalle en móvil y pagina más de 6 sesiones', async () => {
    setViewport(360, 800);
    const many = Array.from({ length: 7 }, (_, idx) =>
      makeClosedSession(`s-${idx + 1}`, `Sesión ${idx + 1}`, '2026-11-01T12:00:00.000Z'),
    );
    const wrapper = mount(ArchivedSessionsView, {
      props: { sessions: many, selectedDetail: null, nowIso: NOW },
    });

    expect(wrapper.text()).toContain('Página 1 de 2');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Sesión 1'))
      ?.trigger('click');
    expect(wrapper.emitted('select-session')?.[0]).toEqual(['s-1']);
    expect(wrapper.text()).toContain('Volver al historial');

    // En móvil el detalle divide en sub-pestañas Resumen | Tickets (0)
    await wrapper.setProps({
      selectedDetail: { session: many[0]!, cut: null, breakdowns: [], tickets: [] },
    });
    expect(wrapper.text()).toContain('Resumen');
    await wrapper
      .findAll('button[role="tab"]')
      .find((btn) => btn.text().includes('Tickets (0)'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Sin tickets históricos en esta sesión');

    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Volver al historial'))
      ?.trigger('click');
    await wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Siguiente'))
      ?.trigger('click');
    expect(wrapper.text()).toContain('Página 2 de 2');
    expect(wrapper.text()).toContain('Sesión 7');
  });
});
