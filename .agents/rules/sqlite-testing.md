---
trigger: glob
description: "Reglas de esquema SQLite 3 (3FN, 21 tablas, 3 vistas), transacciones ACID, aislamiento de terceros vs cortes de caja, tests exclusivos en tests/ (nunca en src/), cobertura >= 90% en código nuevo, <1% duplicación y política Anti-Mocking contra falsos positivos en lectorpobre-pos."
globs: "src/database/**, src/core/**, src/modules/**/store/**, tests/**"
---

# Reglas Especializadas — SQLite 3 (3FN), Cobertura y Pruebas Mantenibles (`lectorpobre-pos`)

Aplica estas reglas siempre que modifiques migraciones, repositorios SQLite, servicios de dominio, stores o cualquier suite de pruebas (`UT-*`, `IT-DB-*`, `ST-*`, `PT-01`, `SEC-*`).

## 1. Base de Datos SQLite 3 (3FN — 21 Tablas, 3 Vistas, 3 Triggers)
- **Orden de pragmas al abrir BD (`IDatabaseAdapter.open`):** si `PRAGMA user_version === 0` (BD nueva), ejecutar **`PRAGMA auto_vacuum = INCREMENTAL;`** **antes** de `PRAGMA journal_mode = WAL;` y **fuera de transacción**. En toda conexión activar `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;` y `PRAGMA busy_timeout = 5000;`.
- **SQL 100 % parametrizado (`RNF-05`):** usar siempre placeholders `?`; prohibida la interpolación o concatenación de variables en sentencias SQL.
- **Transacciones ACID (`RNF-06`):** confirmación de ticket (`draft` → `confirmed`), cancelación confirmada, ajustes/importaciones críticas (`set`/`delta`), notas de entrada/terceros, liquidaciones y corte de sesión corren dentro de `runTransaction(...)` (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`) impidiendo existencias negativas (`CHECK stock >= 0`).
- **Invariantes del esquema (`001_initial_schema.sql`):**
  - **Modelo padre + variantes:** `products` (entidad padre), `product_variants` (unidad vendible con `price_cents`, `cost_cents`, `stock`, `sku`, `sanity_variant_key`, `is_default`) y `variant_attributes` (3FN). Todo producto simple genera **1 fila implícita** en `product_variants` (`is_default = 1`, `label = 'Estándar'`, `sanity_variant_key = NULL`) para unificar tickets, reservas, Kardex y CSV `P6.5-C`.
  - **`ticket_items`:** referencia a `product_variants(id)` con **`UNIQUE (ticket_id, variant_id)`** para `ON CONFLICT` en `upsertTicketItem` (permitiendo varias variantes distintas del mismo diseño en un mismo ticket) y guarda snapshots históricos inmutables al confirmar (`product_name_snapshot`, `variant_label_snapshot`, `unit_price_cents_snapshot`, `unit_cost_cents_snapshot`).
  - **Entradas y Puntos de Venta Terceros (`RF-28`..`RF-31`):** `partner_locations`, `inventory_notes`, `inventory_note_items`, `partner_settlements` y `partner_settlement_items` operan completamente separados de `work_sessions` / `session_cuts` (nunca alteran `physical_cash_gross_cents` ni se borran al purgar sesiones archivadas). Todo envío a tercero (`partner_consignment_out`, `partner_wholesale_out`) descuenta `product_variants.stock`; devoluciones y liquidaciones se validan contra `v_partner_consignment_stock` (`INSUFFICIENT_CONSIGNMENT_STOCK`).
  - **Vistas y Kardex:** reservas calculadas mediante `v_variant_available_stock`, totales vivos en `v_ticket_totals`, saldo en consignación en `v_partner_consignment_stock` e historial trazado por `inventory_movements.variant_id` con los 10 valores exactos de `movement_type`: `ticket_sale`, `ticket_cancel_restore`, `ticket_cancel_no_restore`, `restock`, `manual_adjust`, `csv_import`, `initial_load`, `partner_consignment_out`, `partner_consignment_return`, `partner_wholesale_out`.
  - **Restricciones y triggers:** `tickets` mantiene `CHECK (status != 'confirmed' OR payment_method_code IS NOT NULL)`; `products` nace `'pos_only'` (`sanity_id IS NULL`) en alta manual y exige `sanity_id` no nulo en `'web_sync'`; 3 triggers protegen la jerarquía categoría-subcategoría en `INSERT`/`UPDATE`.
  - **Folios, fechas, almacenamiento y respaldos:** folios monotónicos con `last_ticket_seq`, `last_inventory_note_seq` y `last_settlement_seq` en `app_settings`; fechas ISO-8601 UTC desde reloj inyectable `IClock` (nunca `datetime()` con espacio ni `Date.now()` directo); cero `BLOB`s en SQLite; `PRAGMA wal_checkpoint(TRUNCATE);` antes de exportar backup; `PRAGMA integrity_check` + validación de `user_version` antes de restaurar (`BACKUP_CORRUPTED`).
  - **Migraciones *forward-only*:** nunca editar una migración ya aplicada; crear `002_...sql` incrementando `PRAGMA user_version` sin perder historial previo (`RNF-07`).

## 2. Umbrales de Cobertura (`>= 90 %` en Código Nuevo) y Duplicación (`< 1 %`)
Al terminar cualquier implementación, verifica siempre el reporte real V8 con `pnpm run test:coverage` y el análisis CPD:
- **Regla transversal obligatoria:** todo archivo o bloque **nuevo o modificado** debe alcanzar **`>= 90 %` de cobertura** (sentencias y ramas) y mantener **`< 1 %` de duplicación (CPD)** — tanto en código productivo como sin duplicar DDL/helpers opacos.
- **Pisos mínimos históricos por capa (`docs/VyV_LectorPobre_POS.md` v2.3):**
  - `src/core/domain/` y `src/core/services/`: **`>= 90 %`** (ramas) — dinero en centavos, comisiones `bps`, cortes, reservas de stock, PDF y codec CSV `P6.5-C`.
  - `src/database/` (repositorios y migraciones 3FN): **`>= 85 %`** sobre SQLite real (`better-sqlite3`).
  - `src/modules/*/store` (Pinia): **`>= 70 %`**.
  - Global del proyecto: **`>= 75 %`** en MVP (**`>= 80 %`** en `v1.0.0`).

## 3. Política Anti-Mocking en Partes Críticas (*Real Code First* — Cero Falsos Positivos)
- **PROHIBIDO simular o mockear partes críticas del sistema** para inflar cobertura o simplificar tests, ya que genera **falsos positivos (*falsos pass*)** cuando el sistema real pudo haber fallado:
  - Aritmética monetaria en centavos MXN, redondeo de comisiones `bps`, fórmulas de corte (`physical_cash_gross_cents`, `net_profit_cents`), validación de stock disponible y variantes, filtro `web_sync` vs `pos_only`, codec/saneamiento CSV `P6.5-C`, repositorios y constraints/triggers/rollback ACID en SQLite, lógica de Pinia stores y renderizado real de componentes Vue.
- **Integración SQLite real obligatoria:** en Vitest/Node usa `better-sqlite3` ejecutando el archivo real `src/database/migrations/001_initial_schema.sql` (nunca DDL copiado en strings ni repositorios simulados).
- **Dobles permitidos únicamente en fronteras externas:** mockea/inyecta solo adaptadores de plataforma (`IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`) o APIs nativas/DOM ausentes en `happy-dom`, documentando brevemente en español el motivo cuando un stub de frontera sea necesario.

## 4. Ubicación Estricta en `tests/` y Estándares de Mantenibilidad
- **Ubicación exclusiva en `tests/` (prohibido ensuciar `src/`):** todos los tests (`*.spec.ts`, `*.test.ts`), fábricas (`tests/factories/`), Page Objects (`tests/e2e/pages/`) y fixtures (`tests/fixtures/`) deben crearse **únicamente dentro de `tests/`** (`tests/unit/`, `tests/integration/`, `tests/e2e/`). **PROHIBIDO** co-localizar archivos de prueba o mocks dentro de `src/` (`sonar.sources=src` / `sonar.tests=tests`).
- **Fábricas tipadas (`tests/factories/`):** usa helpers con *overrides* parciales (`makeProduct`, `makeVariant`, `makeTicket`, etc.) en lugar de duplicar objetos literales grandes en cada test.
- **Estructura AAA + DAMP y determinismo:** bloques *Arrange / Act / Assert* claros, `FakeClock` inyectable, BD aislada y limpia por caso (`beforeEach`/`afterEach`), descripciones `describe`/`it` en **español** con trazabilidad (`@satisfies RF-XX` / `UT-*`, `IT-DB-*`) y fábricas/helpers en **inglés**. Para casos borde (BVA), usa `it.each(...)`.
- **Pruebas Frontend (`@vue/test-utils` + `happy-dom`):** prefiere `mount` sobre `shallowMount` en flujos críticos; valida comportamiento observable, accesibilidad (`aria-live`, `aria-checked`, `aria-disabled`, manejo de foco y `Escape` en *Bottom Sheets* / modales destructivos), ausencia de buscador dentro del ticket (`RF-07`), banner Modo Demo (`RC-07`) y **limpieza de timers/listeners/`objectURLs` tras `wrapper.unmount()`** (sin acoplarse a clases CSS frágiles).
- **E2E Playwright (`sql.js`):** corre contra el build de producción (`pnpm build && pnpm preview`), usa Page Objects ligeros (`tests/e2e/pages/`) y locators accesibles (`getByRole` → `getByLabel` → `getByText` → `data-testid`), cubre **ambos viewports obligatorios (`360×800 px` smartphone y `1024×768 px` tableta XPPen)** y mantiene **cero `waitForTimeout`**.
- **Rendimiento (`PT-01`) y cobertura mínima por flujo:** verifica `<= 2,000` variantes bajo `< 100 ms` búsqueda / `< 50 ms` confirmación ACID / `< 500 ms` exportación CSV, cubriendo siempre: (1) **camino feliz**, (2) **casos borde y BVA** (stock `0`, variantes simples/múltiples, corte con borradores, límites CSV) y (3) **casos negativos/seguridad** (rollback ACID por sobreventa, SQLi, XSS/`v-html`, CSV Formula Injection, backup corrupto).
