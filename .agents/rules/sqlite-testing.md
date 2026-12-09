---
trigger: glob
description: "Reglas de esquema SQLite 3 (3FN, 16 tablas), transacciones ACID, política Anti-Mocking, umbrales de cobertura diferenciados y pruebas mantenibles en lectorpobre-pos."
globs: "src/database/**, src/core/**, src/modules/**/store/**, tests/**, **/*.spec.ts"
---

# Reglas Especializadas — SQLite 3 (3FN), Cobertura y Pruebas Mantenibles (`lectorpobre-pos`)

Aplica estas reglas siempre que modifiques migraciones, repositorios SQLite, servicios de dominio, stores o cualquier suite de pruebas (`UT-*`, `IT-DB-*`, `ST-*`, `PT-01`, `SEC-*`).

## 1. Base de Datos SQLite 3 (3FN — 16 Tablas)
- **Orden de pragmas al abrir BD (`IDatabaseAdapter.open`):** si `PRAGMA user_version === 0` (BD nueva), ejecutar **`PRAGMA auto_vacuum = INCREMENTAL;`** **antes** de `PRAGMA journal_mode = WAL;` y **fuera de transacción**. En toda conexión activar `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;` y `PRAGMA busy_timeout = 5000;`.
- **SQL 100 % parametrizado (`RNF-05`):** usar siempre placeholders `?`; prohibida la interpolación o concatenación de variables en sentencias SQL.
- **Transacciones ACID (`RNF-06`):** confirmación de ticket (`draft` → `confirmed`), cancelación confirmada, ajustes/importaciones críticas y corte de sesión corren dentro de `runTransaction(...)` (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`) impidiendo existencias negativas (`CHECK stock >= 0`).
- **Invariantes del esquema (`001_initial_schema.sql`):**
  - **Modelo padre + variantes:** `products` (entidad padre), `product_variants` (unidad vendible con `price_cents`, `cost_cents`, `stock`, `sku`, `sanity_variant_key`, `is_default`) y `variant_attributes` (3FN). Todo producto simple genera **1 fila implícita** en `product_variants` (`is_default = 1`, `label = 'Estándar'`, `sanity_variant_key = NULL`) para unificar tickets, reservas, Kardex y CSV `P6.5-C`.
  - **`ticket_items`:** referencia a `product_variants(id)` con **`UNIQUE (ticket_id, variant_id)`** para `ON CONFLICT` en `upsertTicketItem` (permitiendo varias variantes distintas del mismo diseño en un mismo ticket) y guarda snapshots históricos inmutables al confirmar (`product_name_snapshot`, `variant_label_snapshot`, `unit_price_cents_snapshot`, `unit_cost_cents_snapshot`).
  - **Vistas y Kardex:** reservas calculadas mediante `v_variant_available_stock`, totales vivos en `v_ticket_totals` e historial trazado por `inventory_movements.variant_id` con `movement_type` exacto: `ticket_sale`, `ticket_cancel_restore`, `ticket_cancel_no_restore`, `restock`, `manual_adjust`, `csv_import`, `initial_load`.
  - **Restricciones y triggers:** `tickets` mantiene `CHECK (status != 'confirmed' OR payment_method_code IS NOT NULL)`; `products` nace `'pos_only'` (`sanity_id IS NULL`) en alta manual y exige `sanity_id` no nulo en `'web_sync'`; 3 triggers protegen la jerarquía categoría-subcategoría en `INSERT`/`UPDATE`.
  - **Folio, fechas, almacenamiento y respaldos:** folio monotónico con `last_ticket_seq` en `app_settings`; fechas ISO-8601 UTC desde reloj inyectable `IClock` (nunca `datetime()` con espacio ni `Date.now()` directo); cero `BLOB`s en SQLite; `PRAGMA wal_checkpoint(TRUNCATE);` antes de exportar backup; `PRAGMA integrity_check` + validación de `user_version` antes de restaurar (`BACKUP_CORRUPTED`).
  - **Migraciones *forward-only*:** nunca editar una migración ya aplicada; crear `002_...sql` incrementando `PRAGMA user_version` sin perder historial previo (`RNF-07`).

## 2. Umbrales de Cobertura Diferenciada (`docs/VyV_LectorPobre_POS.md` v2.2)
Verifica siempre el reporte real V8 ejecutando `pnpm run test:coverage`:
- **`src/core/domain/` y `src/core/services/`:** **`>= 90 %`** de cobertura (ramas) — dinero en centavos, comisiones `bps`, cortes, reservas de stock, PDF y codec CSV `P6.5-C`.
- **`src/database/` (repositorios y migraciones 3FN):** **`>= 85 %`** sobre SQLite real (`better-sqlite3`).
- **`src/modules/*/store` (Pinia):** **`>= 70 %`**.
- **Global del proyecto:** **`>= 75 %`** en MVP (**`>= 80 %`** en `v1.0.0`), exigiendo **`>= 90 %`** en toda lógica crítica nueva o modificada.

## 3. Política Anti-Mocking en Secciones Críticas (*Real Code First*)
- **PROHIBIDO mockear o simular lógica crítica** para inflar cobertura o simplificar pruebas:
  - Aritmética monetaria en centavos MXN, redondeo de comisiones `bps`, fórmulas de corte (`physical_cash_gross_cents`, `net_profit_cents`), validación de stock disponible, filtro `web_sync` vs `pos_only`, codec/saneamiento CSV `P6.5-C`, repositorios SQLite ni renderizado real de componentes Vue.
- **Integración SQLite real obligatoria:** en Vitest/Node usa `better-sqlite3` ejecutando el archivo real `src/database/migrations/001_initial_schema.sql` (nunca DDL copiado en strings).
- **Dobles permitidos únicamente en fronteras externas:** mockea/inyecta solo adaptadores de plataforma (`IFileTransferAdapter`, `IDeviceFeedbackAdapter`, `IPreferencesAdapter`) o APIs nativas/DOM ausentes en `happy-dom`, documentando brevemente en español el motivo cuando un stub de frontera sea necesario.

## 4. Estándares de Diseño y Mantenibilidad en Pruebas
- **Fábricas tipadas (`tests/factories/`):** usa helpers con *overrides* parciales (`makeProduct`, `makeVariant`, `makeTicket`, etc.) en lugar de duplicar objetos literales grandes en cada test.
- **Estructura AAA + DAMP y determinismo:** bloques *Arrange / Act / Assert* claros, `FakeClock` inyectable, BD aislada y limpia por caso (`beforeEach`/`afterEach`), descripciones `describe`/`it` en **español** con trazabilidad (`@satisfies RF-XX` / `UT-*`, `IT-DB-*`) y fábricas/helpers en **inglés**. Para casos borde (BVA), usa `it.each(...)`.
- **Pruebas Frontend (`@vue/test-utils` + `happy-dom`):** prefiere `mount` sobre `shallowMount` en flujos críticos; valida comportamiento observable, accesibilidad (`aria-live`, `aria-checked`, `aria-disabled`, manejo de foco y `Escape` en *Bottom Sheets* / modales destructivos), ausencia de buscador dentro del ticket (`RF-07`), banner Modo Demo (`RC-07`) y **limpieza de timers/listeners/`objectURLs` tras `wrapper.unmount()`** (sin acoplarse a clases CSS frágiles).
- **E2E Playwright (`sql.js`):** corre contra el build de producción (`pnpm build && pnpm preview`), usa Page Objects ligeros (`tests/e2e/pages/`) y locators accesibles (`getByRole` → `getByLabel` → `getByText` → `data-testid`), cubre **ambos viewports obligatorios (`360×800 px` smartphone y `1024×768 px` tableta XPPen)** y mantiene **cero `waitForTimeout`**.
- **Rendimiento (`PT-01`) y cobertura mínima por flujo:** verifica `<= 2,000` variantes bajo `< 100 ms` búsqueda / `< 50 ms` confirmación ACID / `< 500 ms` exportación CSV, cubriendo siempre: (1) **camino feliz**, (2) **casos borde y BVA** (stock `0`, variantes simples/múltiples, corte con borradores, límites CSV) y (3) **casos negativos/seguridad** (rollback ACID por sobreventa, SQLi, XSS/`v-html`, CSV Formula Injection, backup corrupto).
