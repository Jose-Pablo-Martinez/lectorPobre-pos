/**
 * @file clock.spec.ts
 * @description Pruebas unitarias del puerto inyectable `IClock`, `SystemClock` y `FakeClock`.
 * @satisfies RF-08, RF-21, RNF-10
 */
import { describe, expect, it } from 'vitest';
import { SystemClock } from '@/core/ports';
import { FakeClock } from '../../factories/fakeClock';

describe('clock — reloj inyectable UTC ISO-8601', () => {
  it('SystemClock emite formato ISO-8601 UTC consistente con Date', () => {
    const clock = new SystemClock();

    const iso = clock.nowIso();
    const date = clock.nowDate();

    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(date).toBeInstanceOf(Date);
    expect(Number.isNaN(date.getTime())).toBe(false);
  });

  it('FakeClock avanza milisegundos y días de manera determinista para pruebas de retención', () => {
    const clock = new FakeClock('2026-12-18T10:00:00.000Z');

    clock.advanceDays(60);
    expect(clock.nowIso()).toBe('2027-02-16T10:00:00.000Z');

    clock.advanceMs(3_600_000);
    expect(clock.nowIso()).toBe('2027-02-16T11:00:00.000Z');

    clock.setNow('2026-12-20T00:00:00.000Z');
    expect(clock.nowDate().toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });
});
