/**
 * @file fakeClock.ts
 * @description Reloj determinista en UTC para pruebas unitarias, de integración y retención 60d.
 * @satisfies RF-08, RF-21, RF-32
 */
import type { IClock } from '@/core/ports';

const MS_PER_DAY = 86_400_000;

/**
 * Implementación determinista de `IClock` controlada manualmente en pruebas.
 * @satisfies RF-08, RF-21, RF-32
 */
export class FakeClock implements IClock {
  private currentMs: number;

  constructor(initialIso = '2026-12-18T12:00:00.000Z') {
    this.currentMs = Date.parse(initialIso);
  }

  nowIso(): string {
    return new Date(this.currentMs).toISOString();
  }

  nowDate(): Date {
    return new Date(this.currentMs);
  }

  setNow(iso: string): void {
    this.currentMs = Date.parse(iso);
  }

  advanceMs(ms: number): void {
    this.currentMs += ms;
  }

  advanceDays(days: number): void {
    this.currentMs += days * MS_PER_DAY;
  }
}
