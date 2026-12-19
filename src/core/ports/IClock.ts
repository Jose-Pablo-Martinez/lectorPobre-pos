/**
 * @file IClock.ts
 * @description Puerto inyectable de reloj en UTC ISO-8601 para garantizar determinismo
 * en folios, vigencias de promociones y retención de 60 días en pruebas y producción.
 * @satisfies RF-08, RF-21, RF-32, RNF-03, RNF-10
 */

/** Contrato de reloj inyectable de la aplicación. */
export interface IClock {
  nowIso(): string;
  nowDate(): Date;
}

/** Implementación productiva basada en el reloj del sistema operativo en UTC. */
export class SystemClock implements IClock {
  /**
   * Devuelve la fecha y hora actual en formato ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SS.sssZ`).
   *
   * @returns Cadena temporal UTC determinista de 24 caracteres.
   * @satisfies RF-08, RF-21
   */
  nowIso(): string {
    return new Date().toISOString();
  }

  /**
   * Devuelve una nueva instancia `Date` correspondiente al instante actual.
   *
   * @returns Objeto `Date` actual.
   * @satisfies RNF-10
   */
  nowDate(): Date {
    return new Date();
  }
}
