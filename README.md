# LectorPobre POS (`lectorpobre-pos`)

[![Vue](https://img.shields.io/badge/Vue-3.x-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.x-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Capacitor](https://img.shields.io/badge/Capacitor-Android_APK-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com)
[![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![Vitest](https://img.shields.io/badge/Vitest-Testing-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?logo=githubactions&logoColor=white)](https://github.com/features/actions)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-0F766E?logo=githubpages&logoColor=white)](https://jose-pablo-martinez.github.io/lectorPobre-pos/)

---

**`lectorpobre-pos`** is an **offline-first Point of Sale (POS) and local inventory application** built for **LectorPobre**, an independent art and craft studio specializing in **handmade and semi-artisanal pieces (custom-designed keychains, art prints, stickers, pins, and accessories. Note: It is NOT a bookstore / bookshop)**. It solves the challenge of tracking fast, standing sales during craft fairs (*bazares*) and live events without relying on internet connectivity—preventing stock miscounts, cash-drawer discrepancies across cash, bank transfers, and card terminals, and online overselling when pieces are sent to third-party partner stores. Built with a **modular offline-first architecture** using **Vue 3**, **TypeScript**, **Tailwind CSS**, **Capacitor**, and embedded **SQLite 3**, development prioritizes shipping the **Android `.apk`** for smartphones and tablets first, leaving the browser-based **Web Demo** for last (and desktop PC support for Phase 2).

While the online catalog remains the commercial source of truth for published prices and web products, the POS is responsible for fast visual item/variant selection, simultaneous draft tickets, payment and fee accounting, shift cash cuts with net profit summaries, chronological merchandise entry logs, third-party store tracking (consignment and wholesale), simple offline PDF notes/receipts, one-tap local backups, and fast CSV stock synchronization with the web catalog.

### Table of Contents

- [Live Web Demo](#live-web-demo)
- [Technology Stack](#technology-stack)
- [Architecture Overview](#architecture-overview)
- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [Running Tests](#running-tests)
- [Documentation](#documentation)
- [Contributing](#contributing)

---

### Live Web Demo

Try **`lectorpobre-pos`** directly in your browser (no installation required):

- **URL:** [https://jose-pablo-martinez.github.io/lectorPobre-pos/](https://jose-pablo-martinez.github.io/lectorPobre-pos/)

> **100% Local & Fictitious Data:** Every product, sample photo (`public/demo-images/`), sale, partner record, and cash cut in the Web Demo is synthetic and stored locally in your browser via `sql.js` (SQLite WASM) + IndexedDB. There is no remote backend, no authentication, and no personal or studio production data.

#### 2-Minute Guided Walkthrough
1. **Point of Sale (`/#/pos`):** Browse the pre-seeded catalog with local CC0/PDM demo photos, open the ready-to-checkout draft ticket **`Mesa 2 · Demo`**, try quick discounts, split payment, or offline checkout assistants.
2. **Catalog (`/#/inventory`):** Review the hybrid `web_sync` / `pos_only` catalog, variants, low-stock traffic lights, and Kardex movement history.
3. **Promotions (`/#/promotions`):** Inspect local bundle rules such as **`3 Stickers por $60`**.
4. **Partners (`/#/partners`):** Explore consignment and wholesale tracking isolated from cash cuts.
5. **Cash Cuts (`/#/sessions`):** Check the active **`FILEY · Stand Demo`** session and switch to *Historial archivado* to inspect **`Bazar Tsunami Mérida · Demo`** with its exact `$675.00` reconciliation.
6. **Files (`/#/csv-sync`):** Export the `P6.5-C` CSV (only `web_sync` variants), review `catalogo_sanity_demo.csv` in sync logs, or download **`catalogo_prueba_demo.csv`** to test the Dry-Run importer.
7. **Settings (`/#/settings`):** Notice the forced **Demo Mode** banner/switch and click **Reiniciar datos demo** inside *Modo Demo y diagnóstico* at any time to restore the initial dataset cleanly.

---

### Technology Stack

#### Frontend & UI
| Technology | Version | Purpose |
|---|---|---|
| ![Vue 3](https://img.shields.io/badge/Vue_3-4FC08D?style=flat&logo=vue.js&logoColor=white) | 3.x | Touch-first reactive UI (`<script setup>`, Composition API) |
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) | 5.x | Strict static typing (`strict`, `noUncheckedIndexedAccess`) across domain, SQL & CSV contracts |
| ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white) | 6.x | Instant dev server and optimized asset bundling for lightweight `.apk` builds |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white) | 3.x | Mobile-first responsive utilities (`360×800` phone layout → `768–1279px` XPPen Split View) |
| **Pinia** | 2.x | Lightweight typed state for offline catalog, concurrent multi-tickets, active work session, and CSV sync |
| **Vue Router** | 4.x | Instant view switching via Bottom Tab Bar (phone) and Navigation Rail (tablet) |
| **@lucide/vue** | 1.x | Crisp iconography consistent with the LectorPobre web catalog |

#### Native Android Runtime & Device Hardware
| Technology | Purpose |
|---|---|
| ![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?style=flat&logo=capacitor&logoColor=white) | Compiles the Vue + Vite bundle into a native offline Android `.apk` (smartphones & XPPen tablets) |
| **`@capacitor-community/sqlite`** | Embedded SQLite 3 engine with ACID transactions (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`) |
| **`@capacitor/filesystem` & `@capacitor/share`** | CSV import/export, local thumbnail caching (no SQLite BLOBs), and native Android Share sheet |
| **`@capacitor/haptics` & `@capacitor/clipboard`** | Tactile vibration feedback and native clipboard copy (`RF-36` *"Copy amount"* for external NFC apps) |
| **`@capacitor/preferences`, `app`, `status-bar`** | Lightweight settings (`demo_mode`), safe areas, and Android hardware back-button navigation |

#### Local Business Logic & Persistence (Offline "Backend")

> **No backend server in Phase 1:** All business rules, financial calculations, ACID transactions, and local storage run on-device in **TypeScript + SQLite 3 (`SQL`)**; integration with the remote **Go** web backend (`admin-api` in [`lectorPobre-catalog`](https://github.com/Jose-Pablo-Martinez/lectorPobre-catalog)) happens cleanly decoupled via **CSV `P6.5-C`**.

| Technology | Purpose |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) **`src/core/` + `repositories/`** | Offline "backend" layer: MXN cent arithmetic, split payments (`ticket_payments`), configurable payment fees (`bps` + fixed fee + IVA; `terminal` 5% default), local promotions/discounts, opening cash float & reconciliation, partner consignment settlements, stock guards, CSV `P6.5-C` (`set`/`delta`) codec, PDF builders, and parameterized SQL |
| ![SQLite](https://img.shields.io/badge/SQLite_3-003B57?style=flat&logo=sqlite&logoColor=white) | Strict 3NF local DB (`25 tables`, `3 views`, `PRAGMA auto_vacuum = INCREMENTAL` + `WAL`, `better-sqlite3` in Vitest / `sql.js` in browser) |
| **PapaParse** | RFC 4180 UTF-8 CSV parser/serializer (BOM handling, `set` & `delta` modes, anti-CSV Formula Injection) |
| **MXN Integer Cents** | All prices, discounts, totals, and net profits stored as `INTEGER` cents (zero float drift) |

#### Testing, Security & CI/CD
| Technology | Purpose |
|---|---|
| ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat&logo=githubactions&logoColor=white) | Automated CI pipeline: `vue-tsc`, ESLint, Vitest + SQLite, Gitleaks, `pnpm audit`, SonarCloud, Playwright & debug `.apk` |
| ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat&logo=vitest&logoColor=white) | Unit, CSV contract (`P6.5-C`), and real in-memory SQLite integration tests |
| ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat&logo=playwright&logoColor=white) | Lightweight Chromium smoke E2E tests in smartphone (`360×800`) & XPPen (`1024×768`) viewports |
| ![ESLint](https://img.shields.io/badge/ESLint-4B32C3?style=flat&logo=eslint&logoColor=white) | Code style + `no-restricted-imports` enforcing hexagonal port isolation |
| ![SonarCloud](https://img.shields.io/badge/SonarCloud-F3702A?style=flat&logo=sonarcloud&logoColor=white) | Static analysis, code coverage tracking, and technical debt monitoring |

---

### Architecture Overview

```
 ┌──────────────────────────────────────────────────────────────────────┐
 │          Touch-First UI (Vue 3 + Tailwind CSS + Lucide)              │
 │   modules/pos · inventory · partners · sessions · csv-sync · settings  │
 └──────────────────────────────────┬───────────────────────────────────┘
                                    │
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │               Reactive State (Pinia Stores)                          │
 │  catalog · tickets · partners · session · sync · settings            │
 └──────────────┬───────────────────────────────────────┬───────────────┘
                │                                       │
 ┌──────────────▼──────────────────┐     ┌──────────────▼───────────────┐
 │   Pure Domain Core (src/core/)  │     │  Repositories & Migrations   │
 │   MXN cents · bps · PDFs ·      │◄────┤  (src/database/ — 3NF SQL)   │
 │   PapaParse P6.5-C CSV codec    │     │  Parameterized SQL + Kardex  │
 └──────────────┬──────────────────┘     └──────────────┬───────────────┘
                │                                       │
                └───────────────────┬───────────────────┘
                                    │ TypeScript Ports (src/core/ports/)
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │   Platform Adapters (src/platform/)                                  │
 │   ├── capacitor/  → Android / XPPen (SQLite, Share, Haptics, FS)     │
 │   ├── web/        → Browser Demo (sql.js) & Vitest Node (better-sqlite3)│
 │   └── tauri/      → Phase 2 Desktop PC (Windows / macOS / Linux)     │
 └──────────────────────────────────┬───────────────────────────────────┘
                                    │ Decoupled CSV UTF-8 Bridge (P6.5-C)
                                    │ (Only web_sync with sanity_id)
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │   LectorPobre Web Control Panel (admin/ Go) ──► Sanity.io NoSQL CMS  │
 └──────────────────────────────────────────────────────────────────────┘
```

All OS-dependent APIs stay isolated behind `IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, and `IPreferencesAdapter` in `src/core/ports/`. During fairs, sales run offline against `lectorpobre_prod.db`; afterward, the operator exports `stock_actualizado.csv` via Android Share and uploads it through the web panel's `Preview → Commit` workflow (`P6.5-C`).

---

### Quick Start

#### Prerequisites

- **Node.js** 22+ LTS — [nodejs.org](https://nodejs.org)
- **pnpm** 12.x+ — Windows: `iwr https://get.pnpm.io/install.ps1 -useb | iex` / macOS: `brew install pnpm`
- **For Android `.apk` builds only:**
  - **JDK** 21 LTS (required by Capacitor 8 / Gradle 8.14)
  - **Android SDK** (Command-Line Tools or Android Studio) with `ANDROID_HOME` configured
  - A local signing `.keystore` stored **outside the repository** for release updates without losing SQLite data

#### Installation (Browser Dev & Demo Mode)

```bash
# 1. Clone the repository
git clone https://github.com/Jose-Pablo-Martinez/lectorpobre-pos.git
cd lectorpobre-pos

# 2. Install dependencies
pnpm install

# 3. Set up local environment (optional)
cp .env.example .env.local

# 4. Start the local Vite development server (runs Web Adapter + Demo Mode)
pnpm dev
```

The web preview will be available at `http://localhost:5173`.

#### Building the Android `.apk`

```bash
# 1. Build production web assets
pnpm build

# 2. Sync assets and plugins with the native Android project
pnpm exec cap sync android

# 3. Compile a debug APK via Gradle (or build signed release APK locally)
cd android
./gradlew assembleDebug
```

#### Troubleshooting: pnpm on Windows

1. **"pnpm is not recognized as an internal or external command"**: If your global `pnpm` installation is unavailable on Windows, prefix commands with `npx` (e.g., `npx pnpm install`, `npx pnpm test`).
2. **`ERR_PNPM_IGNORED_BUILDS` during installation**: Modern pnpm versions block post-install build scripts by default. If prompted (for native dependencies like `esbuild` or `better-sqlite3`), run `npx pnpm approve-builds`, select the packages with `<space>`, press `<enter>`, and re-run `pnpm install`.

---

### Project Structure

```
lectorpobre-pos/
├── .agents/
│   ├── rules/                       # Glob rules (quality-security-sonarqube.md, sqlite-testing.md)
│   └── skills/                      # Domain skills (pos-ui-ux-quality, check-pr)
├── .github/
│   ├── ISSUE_TEMPLATE/              # GitHub issue templates
│   ├── PULL_REQUEST_TEMPLATE.md     # PR verification checklist
│   ├── release.yml                  # Automated GitHub release notes categories
│   └── workflows/
│       └── ci.yml                   # Typecheck, ESLint, Vitest+SQLite, Gitleaks, SonarCloud, Playwright & APK
│
├── android/                         # Capacitor Android native project (generated & synced)
│
├── src/
│   ├── core/                        # Framework-agnostic pure TypeScript domain
│   │   ├── domain/                  # Product, ProductVariant, WorkSession, Ticket, Partner, InventoryNote, AppErrorCode
│   │   ├── services/                # money.ts, cutCalculator.ts, partnerCalculator.ts, csvCodec.ts, ticketPdfBuilder.ts, inventoryNotePdfBuilder.ts, inventoryStockPdfBuilder.ts
│   │   └── ports/                   # IDatabaseAdapter, IFileTransferAdapter, IDeviceFeedbackAdapter, IPreferencesAdapter
│   │
│   ├── platform/                    # OS-specific adapter implementations
│   │   ├── capacitor/               # Android / XPPen adapters (@capacitor-community/sqlite, filesystem, share, haptics, clipboard)
│   │   ├── web/                     # Browser / Demo (sql.js) & Vitest Node (better-sqlite3) adapters
│   │   └── index.ts                 # Runtime platform adapter factory
│   │
│   ├── database/                    # SQLite 3NF persistence layer (25 tables, 3 views, 3 triggers)
│   │   ├── migrations/              # Forward-only SQL scripts (001_initial_schema.sql, PRAGMA user_version)
│   │   ├── seeds/                   # Synthetic catalog & work sessions for Demo Mode (lectorpobre_demo.db)
│   │   └── repositories/            # Parameterized SQL repositories (Product, Ticket, Inventory, InventoryNote, Partner, Session, Sync)
│   │
│   ├── modules/                     # Vertical feature slices (Vue 3 + Pinia stores)
│   │   ├── pos/                     # Visual selector (with cached preview), multi-ticket tabs, promos, split payments & offline checkout assistants
│   │   ├── inventory/               # Search/AND filters, 1-by-1 creation, stock traffic-light, entry notes, full-stock PDF report, web_sync/pos_only & Kardex
│   │   ├── partners/                # Third-party stores (consignment/wholesale), dispatches, returns, settlements & PDFs
│   │   ├── sessions/                # Active session history, opening float & cut reconciliation, 2-month archive & PDF
│   │   ├── csv-sync/                # CSV dry-run importer (set & delta) & filtered P6.5-C exporter
│   │   └── settings/                # Isolated Demo Mode toggle, one-tap SQLite backup/restore & local diagnostics
│   │
│   ├── shared/
│   │   ├── components/              # Touch-friendly buttons (>= 48px), StockBadge, BottomSheet, DemoBanner
│   │   └── utils/                   # MXN currency & ISO-8601 date formatters
│   │
│   ├── router/                      # Vue Router routes & Android back-button integration
│   ├── assets/css/                  # Tailwind CSS & Taller Urbano Neo-Pop design tokens
│   └── main.ts                      # App bootstrap, DB pragma initialization & migration runner
│
├── tests/
│   ├── factories/                   # Typed domain factories (makeProduct, makeVariant, makeTicket)
│   ├── unit/                        # Vitest unit tests (MXN cents, stock rules, P6.5-C CSV codec, stores)
│   ├── integration/                 # Real in-memory SQLite 3NF tests (multi-ticket ACID, cuts, 2-month archive, WAL backup)
│   ├── e2e/                         # Playwright Chromium smoke tests (360x800 phone & 1024x768 XPPen)
│   └── fixtures/                    # Sample CSVs & synthetic test datasets
│
├── scripts/                         # Setup, SQLite 3FN verifier, Android doctor & demo seed scripts
├── AGENTS.md                        # Mandatory AI coding agent operating rules
├── CHANGELOG.md                     # Semantic version history (Keep a Changelog)
└── docs/                            # Project planning, implementationPlans/, SQL schema, architecture & V&V documentation
```

---

### Running Tests

```bash
# Static type check & ESLint (including hexagonal import boundary check)
pnpm exec vue-tsc --noEmit
pnpm lint

# Unit & real SQLite integration tests (Vitest)
pnpm exec vitest run

# Unit & integration tests with V8 coverage report
pnpm run test:coverage

# Production web bundle verification
pnpm build

# Smoke E2E — Playwright Chromium (mobile 360x800 & XPPen 1024x768 in Demo Mode)
pnpm exec playwright test
```

---

### Documentation

Full planning and technical documentation is available in [`docs/`](docs/):

| Document | Description |
|---|---|
| [`stack_tecnologico.md`](docs/stack_tecnologico.md) | Base technology stack, device matrix, and Phase 1/2 scope |
| [`ERS_LectorPobre_POS.md`](docs/ERS_LectorPobre_POS.md) ([PDF](docs/ERS_LectorPobre_POS.pdf)) | Formal IEEE 830 / 29148 & ISO 25010 Software Requirements Specification (`RF-01..39`, `RNF-01..10`, `RC-01..07`) |
| [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md) | Step-by-step Sanity NoSQL → strict 3NF SQLite 3 schema (25 tables, 3 views, variants, split payments, promos, partners), ACID flows & `P6.5-C` v2 CSV bridge |
| [`Arquitectura_Detallada_LectorPobre_POS.md`](docs/Arquitectura_Detallada_LectorPobre_POS.md) | Detailed modular + hexagonal architecture, port contracts, security & ADRs |
| [`VyV_LectorPobre_POS.md`](docs/VyV_LectorPobre_POS.md) | Pragmatic Verification & Validation (V&V) plan for solo developer & offline `.apk` |
| [`DEVELOPMENT_GUIDELINES.md`](docs/DEVELOPMENT_GUIDELINES.md) | Code quality, Vue 3.5+, TypeScript 5, ESLint 9, SQLite & testing standards |

#### Demo Mode & Data Privacy

`lectorpobre-pos` physically separates operational business data (`lectorpobre_prod.db`) from portfolio demonstration data (`lectorpobre_demo.db`). Toggling **Demo Mode** in `Settings` switches the active `IDatabaseAdapter` target and displays a persistent banner so real stock and cash cuts are never exposed or altered during demos.

#### Phase 2 Scalability: Desktop PC (Tauri v2)

Desktop support (Windows/macOS/Linux) is excluded from Phase 1 to ship the mobile/tablet MVP quickly, but the architecture requires **0% domain or UI rewrites** to enable it later: `src-tauri/` reuses the same Vite `dist/` bundle and swaps only the adapters behind `IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter`, and `IPreferencesAdapter` (using `@tauri-apps/plugin-sql`, `plugin-dialog`, and `plugin-fs`).

---

### Contributing

1. Create a feature branch from `develop`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Follow **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
3. Ensure all local checks pass before opening a Pull Request:
   ```bash
   pnpm exec vue-tsc --noEmit     # TypeScript check
   pnpm lint                      # ESLint + hexagonal architecture boundary check
   pnpm run test:coverage         # Vitest unit + SQLite integration tests
   pnpm build                     # Vite production bundle check
   ```
4. Never commit `.keystore`, `.jks`, `.db`, `.sqlite`, or real `.csv` files.
5. The GitHub Actions CI pipeline must be green before merging into `main`.

---
---

## Español

**`lectorpobre-pos`** es una aplicación **offline-first de Punto de Venta (POS) e inventario local** para **LectorPobre**, un estudio independiente de **arte y manualidades** especializado en piezas hechas a mano y semiartesanales (llaveros de diseño propio, prints de ilustración, stickers, pines y accesorios; **no es una librería**). Resuelve el problema de registrar ventas rápidas de pie en bazares y eventos sin depender de internet, evitando pérdidas o descuadres de caja entre efectivo físico, transferencias y cobros con terminal, así como sobreventas en línea cuando se envía mercancía a puntos de venta aliados. Construida bajo una **arquitectura modular offline-first** con **Vue 3**, **TypeScript**, **Tailwind CSS**, **Capacitor** y **SQLite 3** local, la planeación prioriza primero la entrega del **`.apk` para smartphones y tabletas Android**, dejando al final el **Modo Demo web** (y el soporte de escritorio PC para Fase 2).

Manteniendo al catálogo web como fuente de verdad comercial de precios y productos publicados en línea, el POS asume la responsabilidad del cobro rápido mediante selector visual de productos y variantes, multi-tickets simultáneos, registro contable por método de pago y comisiones, cortes de caja con utilidad y ganancia neta, control cronológico de entradas de mercancía, gestión de puntos de venta terceros (consignación y compra en firme), comprobantes y notas sencillas en PDF, respaldos locales rápidos y actualización ágil de existencias vía CSV con la tienda web.

### Tabla de Contenidos

- [Demo Web Interactiva](#demo-web-interactiva)
- [Stack Tecnológico](#stack-tecnológico)
- [Visión General de la Arquitectura](#visión-general-de-la-arquitectura)
- [Instalación Rápida](#instalación-rápida)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Ejecución de Tests](#ejecución-de-tests)
- [Documentación](#documentación)
- [Contribución](#contribución)

---

### Demo Web Interactiva

Prueba **`lectorpobre-pos`** directamente en el navegador (sin instalación):

- **URL:** [https://jose-pablo-martinez.github.io/lectorPobre-pos/](https://jose-pablo-martinez.github.io/lectorPobre-pos/)

> **Datos 100 % ficticios y locales:** Todos los productos, fotos de ejemplo (`public/demo-images/`), ventas, aliados y cortes mostrados en la Demo Web son sintéticos y viven localmente en el navegador mediante `sql.js` (SQLite WASM) e IndexedDB. No existe backend remoto, inicio de sesión ni datos reales del estudio.

#### Recorrido Guiado de 2 Minutos
1. **Punto de venta (`/#/pos`):** Explora el catálogo precargado con fotos locales de ejemplo (CC0/PDM), abre el borrador **`Mesa 2 · Demo`**, aplica descuentos o prueba pago mixto y asistentes offline en caja.
2. **Catálogo (`/#/inventory`):** Revisa el catálogo híbrido (`web_sync` / `pos_only`), variantes, semáforo de stock e historial Kardex.
3. **Promociones (`/#/promotions`):** Consulta las reglas locales de descuento, como **`3 Stickers por $60`**.
4. **Aliados (`/#/partners`):** Revisa envíos, consignación y liquidaciones aisladas del corte de caja.
5. **Cortes (`/#/sessions`):** Inspecciona la sesión activa **`FILEY · Stand Demo`** y cambia a *Historial archivado* para ver **`Bazar Tsunami Mérida · Demo`** con arqueo exacto de **`$675.00`**.
6. **Archivos (`/#/csv-sync`):** Exporta el CSV `P6.5-C` (solo variantes `web_sync`), revisa `catalogo_sanity_demo.csv` en el historial o descarga **`catalogo_prueba_demo.csv`** para probar la vista previa *Dry-Run*.
7. **Ajustes (`/#/settings`):** Confirma el switch **Activar Modo Demo** forzado por entorno y usa **Reiniciar datos demo** en *Modo Demo y diagnóstico* para restaurar el estado inicial cuando quieras.

---

### Stack Tecnológico

#### Frontend y UI Táctil
| Tecnología | Versión | Propósito |
|---|---|---|
| ![Vue 3](https://img.shields.io/badge/Vue_3-4FC08D?style=flat&logo=vue.js&logoColor=white) | 3.x | Interfaz reactiva *touch-first* (`<script setup>`, Composition API) |
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) | 5.x | Tipado estricto (`strict`, `noUncheckedIndexedAccess`) en dominio, SQL y contratos CSV |
| ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white) | 6.x | Arranque instantáneo y empaquetado ligero para reducir el peso del `.apk` |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white) | 3.x | Utilidades responsivas *mobile-first* (`360×800` celular → `768–1279px` XPPen Split View) |
| **Pinia** | 2.x | Estado tipado para catálogo offline, multi-tickets concurrentes, sesión activa y sincronización CSV |
| **Vue Router** | 4.x | Navegación instantánea vía barra inferior (*Bottom Tab Bar*) y riel lateral en tableta |
| **@lucide/vue** | 1.x | Iconografía limpia coherente con el catálogo web de LectorPobre |

#### Runtime Nativo Android y Hardware
| Tecnología | Propósito |
|---|---|
| ![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?style=flat&logo=capacitor&logoColor=white) | Compila la app Vue + Vite en un `.apk` Android nativo offline (smartphones y tabletas XPPen) |
| **`@capacitor-community/sqlite`** | Motor SQLite 3 nativo en el dispositivo con transacciones ACID (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`) |
| **`@capacitor/filesystem` y `@capacitor/share`** | Lectura/escritura CSV, caché local de miniaturas (sin BLOBs) y hoja nativa *Compartir* de Android |
| **`@capacitor/haptics` y `@capacitor/clipboard`** | Vibración háptica y copia nativa al portapapeles (`RF-36` *"Copiar monto"* para apps NFC externas) |
| **`@capacitor/preferences`, `app`, `status-bar`** | Ajustes ligeros (`demo_mode`), *safe areas* y manejo del botón físico *Atrás* de Android |

#### Lógica de Negocio Local y Persistencia ("Backend" Offline)

> **Sin servidor backend en Fase 1:** Toda la lógica de negocio, cálculos financieros, validaciones y persistencia transaccional corren localmente en el dispositivo con **TypeScript + SQLite 3 (`SQL`)**; la integración con el backend web remoto en **Go** (`admin-api` de [`lectorPobre-catalog`](https://github.com/Jose-Pablo-Martinez/lectorPobre-catalog)) ocurre de forma desacoplada vía **CSV `P6.5-C`**.

| Tecnología | Propósito |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white) **`src/core/` + `repositories/`** | Capa de "backend" offline: reglas en centavos MXN, pago mixto (`ticket_payments`), comisiones configurables (`bps` + cuota fija + IVA; `terminal` 5 % por defecto), promociones locales, fondo inicial y arqueo en cortes, liquidaciones de consignación, stock disponible, codec CSV `P6.5-C` (`set`/`delta`), PDFs y consultas SQL parametrizadas |
| ![SQLite](https://img.shields.io/badge/SQLite_3-003B57?style=flat&logo=sqlite&logoColor=white) | Base 3FN (`25 tablas`, `3 vistas`, `PRAGMA auto_vacuum = INCREMENTAL` + `WAL`, `better-sqlite3` Vitest / `sql.js` web) |
| **PapaParse** | Parseo y serialización CSV RFC 4180 UTF-8 (manejo BOM, modos `set` y `delta`, anti-*CSV Formula Injection*) |
| **Centavos MXN (`INTEGER`)** | Precios, descuentos, totales, comisiones y ganancias netas guardados como enteros en centavos (cero errores flotantes) |

#### Testing, Seguridad y CI/CD
| Tecnología | Propósito |
|---|---|
| ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat&logo=githubactions&logoColor=white) | Pipeline CI/CD: `vue-tsc`, ESLint, Vitest + SQLite, Gitleaks, `pnpm audit`, SonarCloud, Playwright y `.apk` debug |
| ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat&logo=vitest&logoColor=white) | Tests unitarios, de contrato CSV (`P6.5-C`) y de integración con SQLite real en memoria |
| ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat&logo=playwright&logoColor=white) | Smoke tests E2E en Chromium emulando celular (`360×800`) y tableta XPPen (`1024×768`) |
| ![ESLint](https://img.shields.io/badge/ESLint-4B32C3?style=flat&logo=eslint&logoColor=white) | Reglas de estilo + `no-restricted-imports` para proteger la frontera hexagonal |
| ![SonarCloud](https://img.shields.io/badge/SonarCloud-F3702A?style=flat&logo=sonarcloud&logoColor=white) | Análisis estático continuo, cobertura y control de deuda técnica |

---

### Visión General de la Arquitectura

```
 ┌──────────────────────────────────────────────────────────────────────┐
 │          UI Touch-First (Vue 3 + Tailwind CSS + Lucide)              │
 │   modules/pos · inventory · partners · sessions · csv-sync · settings  │
 └──────────────────────────────────┬───────────────────────────────────┘
                                    │
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │               Estado Reactivo (Pinia Stores)                         │
 │  catalog · tickets · partners · session · sync · settings            │
 └──────────────┬───────────────────────────────────────┬───────────────┘
                │                                       │
 ┌──────────────▼──────────────────┐     ┌──────────────▼───────────────┐
 │   Núcleo de Dominio (src/core/) │     │  Repositorios y Migraciones  │
 │   Centavos MXN · bps · PDFs ·   │◄────┤  (src/database/ — SQL 3FN)   │
 │   Codec CSV PapaParse P6.5-C    │     │  SQL parametrizado + Kardex  │
 └──────────────┬──────────────────┘     └──────────────┬───────────────┘
                │                                       │
                └───────────────────┬───────────────────┘
                                    │ Puertos TypeScript (src/core/ports/)
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │   Adaptadores de Plataforma (src/platform/)                          │
 │   ├── capacitor/  → Android / XPPen (SQLite, Share, Haptics, FS)     │
 │   ├── web/        → Navegador Demo (sql.js) y Vitest Node (better-sqlite3) │
 │   └── tauri/      → Fase 2 Escritorio PC (Windows / macOS / Linux)   │
 └──────────────────────────────────┬───────────────────────────────────┘
                                    │ Puente Desacoplado CSV UTF-8 (P6.5-C)
                                    │ (Solo web_sync con sanity_id)
 ┌──────────────────────────────────▼───────────────────────────────────┐
 │   Panel de Control Web LectorPobre (admin/ Go) ──► Sanity.io NoSQL   │
 └──────────────────────────────────────────────────────────────────────┘
```

Todas las dependencias del sistema operativo se aíslan tras los puertos `IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter` e `IPreferencesAdapter` en `src/core/ports/`. Durante los bazares, las ventas operan sin red sobre `lectorpobre_prod.db`; al finalizar, el operador exporta `stock_actualizado.csv` mediante Android Share para cargarlo en el flujo `Preview → Commit` del Panel Web (`P6.5-C`).

---

### Instalación Rápida

#### Prerrequisitos

- **Node.js** 22+ LTS — [nodejs.org](https://nodejs.org)
- **pnpm** 12.x+ — Windows: `iwr https://get.pnpm.io/install.ps1 -useb | iex` / macOS: `brew install pnpm`
- **Solo para compilar el `.apk` Android:**
  - **JDK** 21 LTS (requerido por Capacitor 8 / Gradle 8.14)
  - **Android SDK** (Command-Line Tools o Android Studio) con `ANDROID_HOME` configurado
  - Una llave de firma `.keystore` local almacenada **fuera del repositorio** para actualizar el `.apk` sin perder la BD SQLite

#### Pasos (Desarrollo en Navegador y Modo Demo)

```bash
# 1. Clonar el repositorio
git clone https://github.com/Jose-Pablo-Martinez/lectorpobre-pos.git
cd lectorpobre-pos

# 2. Instalar dependencias
pnpm install

# 3. Configurar variables locales (opcional)
cp .env.example .env.local

# 4. Levantar el servidor de desarrollo Vite (usa Web Adapter + Modo Demo)
pnpm dev
```

La vista web estará disponible en `http://localhost:5173`.

#### Compilación del `.apk` Android

```bash
# 1. Compilar el bundle de producción
pnpm build

# 2. Sincronizar assets y plugins con el proyecto nativo Android
pnpm exec cap sync android

# 3. Generar APK debug con Gradle (o compilar APK release firmado localmente)
cd android
./gradlew assembleDebug
```

#### Troubleshooting: Uso de pnpm en Windows

1. **"pnpm no se reconoce como un comando interno o externo"**: Si tu instalación global de `pnpm` en Windows falla, antepón `npx` a los comandos (ej. `npx pnpm install`, `npx pnpm test`).
2. **Error `ERR_PNPM_IGNORED_BUILDS` al instalar**: Las versiones recientes de pnpm bloquean scripts de compilación por seguridad. Si ocurre con paquetes como `esbuild` o `better-sqlite3`, ejecuta `npx pnpm approve-builds`, selecciona los paquetes con `<espacio>`, presiona `<enter>` y vuelve a ejecutar `pnpm install`.

---

### Estructura del Proyecto

```
lectorpobre-pos/
├── .agents/
│   ├── rules/                       # Reglas contextuales (quality-security-sonarqube.md, sqlite-testing.md)
│   └── skills/                      # Skills especializadas (pos-ui-ux-quality, check-pr)
├── .github/
│   ├── ISSUE_TEMPLATE/              # Templates de issues de GitHub
│   ├── PULL_REQUEST_TEMPLATE.md     # Checklist de Pull Request
│   ├── release.yml                  # Categorías automáticas de notas de release en GitHub
│   └── workflows/
│       └── ci.yml                   # Typecheck, ESLint, Vitest+SQLite, Gitleaks, SonarCloud, Playwright y APK
│
├── android/                         # Proyecto nativo Capacitor Android (generado y sincronizado)
│
├── src/
│   ├── core/                        # Dominio puro independiente de framework
│   │   ├── domain/                  # Product, ProductVariant, WorkSession, Ticket, Partner, InventoryNote, AppErrorCode
│   │   ├── services/                # money.ts, cutCalculator.ts, partnerCalculator.ts, csvCodec.ts, ticketPdfBuilder.ts, inventoryNotePdfBuilder.ts, inventoryStockPdfBuilder.ts
│   │   └── ports/                   # IDatabaseAdapter, IFileTransferAdapter, IDeviceFeedbackAdapter, IPreferencesAdapter
│   │
│   ├── platform/                    # Implementaciones de adaptadores por plataforma
│   │   ├── capacitor/               # Adaptadores Android / XPPen (@capacitor-community/sqlite, filesystem, share, haptics, clipboard)
│   │   ├── web/                     # Adaptadores Navegador/Demo (sql.js) y Vitest Node (better-sqlite3)
│   │   └── index.ts                 # Factory que resuelve el adaptador en tiempo de ejecución
│   │
│   ├── database/                    # Capa de persistencia SQLite 3FN (25 tablas, 3 vistas, 3 triggers)
│   │   ├── migrations/              # Scripts SQL incrementales (001_initial_schema.sql, PRAGMA user_version)
│   │   ├── seeds/                   # Catálogo y sesiones ficticias para Modo Demo (lectorpobre_demo.db)
│   │   └── repositories/            # Repositorios SQL parametrizados (Product, Ticket, Inventory, InventoryNote, Partner, Session, Sync)
│   │
│   ├── modules/                     # Módulos funcionales (Vue 3 + Pinia stores)
│   │   ├── pos/                     # Selector visual con preview, pestañas multi-ticket, promociones, pago mixto y asistentes offline en caja
│   │   ├── inventory/               # Buscador/filtros AND, alta manual 1 a 1, semáforo, notas de entrada, reporte PDF de stock, web_sync/pos_only y Kardex
│   │   ├── partners/                # Puntos de venta terceros (consignación y compra en firme), remisiones, liquidaciones y PDFs
│   │   ├── sessions/                # Historial activo, fondo inicial/arqueo y corte, memoria 2 meses y PDF
│   │   ├── csv-sync/                # Importador Dry-Run (set y delta) y exportador filtrado P6.5-C
│   │   └── settings/                # Conmutador de Modo Demo aislado, respaldo SQLite en 1 botón y diagnóstico local
│   │
│   ├── shared/
│   │   ├── components/              # Botones táctiles (>= 48px), StockBadge, BottomSheet, DemoBanner
│   │   └── utils/                   # Formateadores de moneda MXN y fechas ISO-8601
│   │
│   ├── router/                      # Rutas Vue Router e integración con botón Atrás de Android
│   ├── assets/css/                  # Tailwind CSS y tokens visuales Taller Urbano Neo-Pop
│   └── main.ts                      # Arranque, pragmas SQLite y ejecutor de migraciones
│
├── tests/
│   ├── factories/                   # Fábricas tipadas de dominio (makeProduct, makeVariant, makeTicket)
│   ├── unit/                        # Tests unitarios Vitest (centavos, stock, codec CSV P6.5-C, stores)
│   ├── integration/                 # Tests SQLite reales 3FN en memoria (multi-ticket ACID, cortes, memoria 2 meses, backup WAL)
│   ├── e2e/                         # Smoke tests Playwright Chromium (360x800 celular y 1024x768 XPPen)
│   └── fixtures/                    # CSVs de prueba y datasets sintéticos
│
├── scripts/                         # Scripts de entorno, verificador SQLite 3FN, doctor Android y semillas demo
├── AGENTS.md                        # Reglas operativas obligatorias para agentes IA
├── CHANGELOG.md                     # Historial de versiones semánticas (Keep a Changelog)
└── docs/                            # Documentación técnica, implementationPlans/, BD SQL, arquitectura y V&V
```

---

### Ejecución de Tests

```bash
# Verificación estática de tipos y ESLint (incluye validación de frontera hexagonal)
pnpm exec vue-tsc --noEmit
pnpm lint

# Tests unitarios y de integración SQLite real (Vitest)
pnpm exec vitest run

# Tests con reporte de cobertura V8
pnpm run test:coverage

# Verificación del build de producción web
pnpm build

# Smoke E2E — Playwright Chromium (viewports 360x800 y 1024x768 en Modo Demo)
pnpm exec playwright test
```

---

### Documentación

La documentación técnica completa se encuentra en [`docs/`](docs/):

| Documento | Descripción |
|---|---|
| [`stack_tecnologico.md`](docs/stack_tecnologico.md) | Stack tecnológico base, matriz de dispositivos y alcance Fase 1/2 |
| [`ERS_LectorPobre_POS.md`](docs/ERS_LectorPobre_POS.md) ([PDF](docs/ERS_LectorPobre_POS.pdf)) | Especificación formal IEEE 830 / 29148 e ISO 25010 (`RF-01..39`, `RNF-01..10`, `RC-01..07`) |
| [`Planificacion_BaseDatos_SQL_LectorPobre_POS.md`](docs/Planificacion_BaseDatos_SQL_LectorPobre_POS.md) | Guía paso a paso Sanity NoSQL → SQLite 3 en 3FN (25 tablas, 3 vistas, variantes, pago mixto, promos, terceros), flujos ACID y puente CSV `P6.5-C` v2 |
| [`Arquitectura_Detallada_LectorPobre_POS.md`](docs/Arquitectura_Detallada_LectorPobre_POS.md) | Arquitectura detallada modular + hexagonal, contratos de puertos, seguridad y ADRs |
| [`VyV_LectorPobre_POS.md`](docs/VyV_LectorPobre_POS.md) | Plan de Verificación y Validación (V&V) adaptado a 1 desarrollador y `.apk` offline |
| [`DEVELOPMENT_GUIDELINES.md`](docs/DEVELOPMENT_GUIDELINES.md) | Estándares de código, Vue 3.5+, TypeScript 5, ESLint 9, SQLite y testing |

#### Modo Demo y Privacidad de Datos

`lectorpobre-pos` separa físicamente los datos reales del negocio (`lectorpobre_prod.db`) de los datos ficticios para portafolio (`lectorpobre_demo.db`). Al activar el **Modo Demo** desde `Ajustes`, `IDatabaseAdapter` cambia el archivo activo y muestra un banner permanente para evitar cualquier mezcla o exposición accidental.

#### Escalabilidad a Fase 2: Escritorio PC (Tauri v2)

El soporte de escritorio (Windows/macOS/Linux) queda fuera del MVP móvil, pero requiere **0 % de reescritura en dominio o vistas** para activarse después: `src-tauri/` reutiliza el mismo bundle `dist/` de Vite y únicamente sustituye los adaptadores detrás de `IDatabaseAdapter`, `IFileTransferAdapter`, `IDeviceFeedbackAdapter` e `IPreferencesAdapter` (`@tauri-apps/plugin-sql`, `plugin-dialog` y `plugin-fs`).

---

### Contribución

1. Crea una rama a partir de `develop`:
   ```bash
   git checkout -b feat/nombre-de-la-funcionalidad
   ```
2. Utiliza **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
3. Asegúrate de que todas las validaciones pasen localmente antes de abrir un PR:
   ```bash
   pnpm exec vue-tsc --noEmit     # Chequeo TypeScript
   pnpm lint                      # ESLint + frontera hexagonal
   pnpm run test:coverage         # Tests unitarios + integración SQLite
   pnpm build                     # Validación de compilación Vite
   ```
4. Nunca subas archivos `.keystore`, `.jks`, `.db`, `.sqlite` ni `.csv` reales del negocio.
5. El pipeline de GitHub Actions debe pasar en verde antes de fusionar hacia `main`.
