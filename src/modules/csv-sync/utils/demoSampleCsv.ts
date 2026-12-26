/**
 * @file demoSampleCsv.ts
 * @description Generador puro de un archivo CSV UTF-8 de prueba (`15` columnas canónicas)
 * para demostrar el flujo *Dry-Run* en el Modo Demo sin usar datos reales (`RF-03`, `RC-07`).
 * @satisfies RF-03, RC-07, SEC-01
 */

/** Nombre sugerido para la descarga del archivo CSV de demostración. */
export const DEMO_SAMPLE_CSV_FILENAME = 'catalogo_prueba_demo.csv';

/**
 * Construye un CSV `set` válido con 2 actualizaciones sobre productos `web_sync` demo
 * (`demo-san-01`, `demo-san-02`) y 1 alta web nueva (`demo-san-06`).
 *
 * @returns Contenido UTF-8 listo para descargar o importar en la vista previa Dry-Run.
 * @satisfies RF-03, RC-07
 */
export function buildDemoSampleCsv(): string {
  return [
    'sanity_id,variant_key,sku,slug,nombre,variante,atributos,categoria,subcategorias,stock,precio,activo,imagen_url,imagen_variante_url,palabras_clave',
    'demo-san-01,,STK-GATO-02,sticker-gato-cafe,Sticker Gato Café,,Acabado=Holográfico,Stickers,Holográficos,14,28.00,true,,,gato|cafe|kawaii',
    'demo-san-02,,STK-AJOL-03,sticker-ajolote-nocturno,Sticker Ajolote Nocturno,,Acabado=Mate,Stickers,Holográficos,5,32.00,true,,,ajolote|noche|mexico',
    'demo-san-06,,STK-DEMO-06,sticker-colibri-maya,Sticker Colibrí Maya,,Acabado=Holográfico,Stickers,Holográficos,10,30.00,true,,,colibri|maya|demo',
  ].join('\n');
}
