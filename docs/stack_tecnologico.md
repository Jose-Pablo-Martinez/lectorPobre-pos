# Stack Tecnológico y Arquitectura Base

> **Proyecto:** `lectorpobre-pos` — App Interna de Control de Ventas e Inventario Offline para **Lector Pobre** *(Versión alineada con ERS v1.6 / BD SQL 3FN v2.5 / Arquitectura v2.6)*  
> **Enfoque Fase 1 (Prioridad):** Mobile-First & Touch-First (Android Smartphones + XPPen Magic Drawing Pad / Magic Note Pad)  
> **Enfoque Fase 2 (Escalabilidad preparada):** Escritorio PC (Windows / macOS / Linux) sin reescritura de dominio ni UI  
> **Distribución:** Instalador nativo `.apk` firmado localmente (sin Google Play Store)  
> **Repositorio:** GitHub público con fines de portafolio (código limpio + Modo Demo sin datos reales del negocio)

---

## 1. Filosofía del Proyecto y Prioridades

1. **Mobile-First y Ergonomía Táctil (Prioridad Absoluta):** La aplicación está diseñada para operar de pie, con una sola mano en celular o con lápiz/dedo sobre la tableta **XPPen** en entornos de alta actividad (bazares y funciones de lucha libre), apoyada por asistentes táctiles offline en caja (calculadora de cambio, datos/QR de transferencia y copiar monto para apps NFC externas sin pasarela PCI).
2. **Offline-First Real:** Cero dependencia de internet durante la operación. Toda consulta de catálogo, registro de venta y descuento de existencias ocurre localmente en milisegundos.
3. **Puente Desacoplado hacia la Web NoSQL:** La página web conserva siempre la fuente de verdad de precios y catálogo publicado. El POS agiliza el control local de existencias (ventas presenciales, entradas de mercancía, envíos a terceros e importación CSV `set`/`delta`) y exporta mediante contratos estrictos en **CSV UTF-8 (`P6.5-C` v2, modo `set`)** el stock actualizado únicamente de productos y variantes sincronizados con la web (`web_sync`, excluyendo piezas exclusivas de bazar `pos_only`; no existen piezas defectuosas en inventario).
4. **Escalabilidad a PC sin Deuda Técnica:** El soporte de escritorio queda **descartado del alcance inicial**, pero la arquitectura aísla toda dependencia móvil detrás de interfaces TypeScript para habilitar una compilación nativa de PC en una fase posterior sin refactorizar la lógica de negocio ni las vistas.

---

## 2. Patrón Arquitectónico Elegido

### **Arquitectura Modular por Dominio + Hexagonal Pragmática (Ports & Adapters en Fronteras)**

* **Por qué este patrón:** Combina la velocidad y legibilidad de agrupar por módulos funcionales (*Vertical Slices*) con el desacoplamiento estricto de los puertos y adaptadores únicamente en los puntos dependientes del sistema operativo.
* **Regla de Dependencia Inmutable:**
  * Ningún componente `.vue`, store de Pinia ni servicio de dominio puede importar paquetes de `@capacitor/*` (ni futuros `@tauri-apps/*`).
  * Toda operación de base de datos, archivos, compartición o hardware táctil se consume exclusivamente a través de contratos definidos en `src/core/ports/`.

### Flujo de Capas

    [ UI Vue 3 + Tailwind (Módulos Touch-First) ]
                         │
                         ▼
         [ Estado Reactivo (Pinia Stores) ]
                         │
                         ▼
    [ Núcleo de Dominio Puro (TypeScript / Reglas / CSV) ]
                         │
                         ▼
        [ Puertos / Interfaces (src/core/ports) ]
            ├── IDatabaseAdapter
            ├── IFileTransferAdapter
            ├── IDeviceFeedbackAdapter
            └── IPreferencesAdapter
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
    [ Capacitor ]   [ Web / Mock ]   [ Tauri (Fase 2) ]
    Android/XPPen   Antigravity/Test  Windows/Desktop

---

## 3. Stack Tecnológico Oficial (Fase 1 — Mobile-First)

### 3.1 Frontend, Lenguaje y UI Táctil

| Capa | Tecnología | Justificación técnica y alineación |
| :--- | :--- | :--- |
| **Framework UI** | **Vue 3** (`<script setup>`, Composition API) | Coherencia total con el ecosistema Vue/Nuxt del catálogo web de Lector Pobre; alto rendimiento en dispositivos móviles de gama media. |
| **Lenguaje** | **TypeScript** (Modo estricto: `strict`, `noUncheckedIndexedAccess`) | Garantiza integridad en contratos de inventario y parseo CSV; facilita compartir tipos con el futuro panel admin web. |
| **Empaquetador** | **Vite** | Arranque instantáneo y builds optimizados para reducir el peso final del `.apk`. |
| **Estilos** | **Tailwind CSS** | Utilidades *mobile-first* nativas (`sm:`, `md:`, `lg:`) ideales para adaptar la misma UI de celular vertical a tableta XPPen horizontal. |
| **Iconografía** | **@lucide/vue** | Consistencia visual con los íconos ya utilizados en el sitio web institucional; trazos limpios y legibles en pantalla táctil. |
| **Estado Global** | **Pinia** | Gestión tipada y ligera para catálogo en memoria, carrito de venta rápida y filtros activos. |
| **Navegación** | **Vue Router** | Navegación instantánea mediante barra inferior (*Bottom Tab Bar*) en móvil y riel lateral (*Navigation Rail*) en tableta XPPen. |

### 3.2 Empaquetado Nativo y Capa Android / XPPen

| Componente | Tecnología / Plugin | Rol específico en la app |
| :--- | :--- | :--- |
| **Runtime Nativo** | **Capacitor** (v8 estable) | Compila la aplicación Vue en un proyecto Android nativo generador de `.apk` offline (compatible con celulares Android y XPPen Magic Drawing/Note Pad). |
| **Base de Datos Local** | **`@capacitor-community/sqlite`** | Motor SQLite nativo dentro del dispositivo con soporte para transacciones ACID (`BEGIN ... COMMIT / ROLLBACK`). |
| **Sistema de Archivos** | **`@capacitor/filesystem`** | Lectura de CSV entrante, escritura de CSV de exportación y caché local opcional de miniaturas. |
| **Exportación / Envío** | **`@capacitor/share`** | Invoca la hoja nativa *Compartir* de Android para enviar el archivo `stock_actualizado.csv` por WhatsApp, Telegram, Drive o correo en un toque. |
| **Respuesta Táctil y Portapapeles** | **`@capacitor/haptics` y `@capacitor/clipboard`** | Retroalimentación vibratoria sutil al sumar piezas/alertar stock y copia nativa confiable al portapapeles (`RF-36` *"Copiar monto"* hacia apps NFC externas). |
| **Preferencias Rápidas** | **`@capacitor/preferences`** | Persistencia ligera de ajustes de usuario (tema, último evento activo, bandera de Modo Demo). |
| **Interfaz del Sistema** | **`@capacitor/status-bar`** y **`@capacitor/app`** | Control de barra superior, áreas seguras (*safe areas*) y manejo del botón físico/gesto *Atrás* de Android. |

### 3.3 Persistencia Local y Puente de Datos CSV

| Capa | Tecnología / Estándar | Decisiones obligatorias |
| :--- | :--- | :--- |
| **Motor Relacional** | **SQLite 3** | Archivo único local sin servidor (**25 tablas** en 3FN, **3 vistas**, **3 triggers**). Obligatorio ejecutar `PRAGMA foreign_keys = ON;` en cada apertura de conexión. |
| **Versionado de Esquema** | **Migraciones SQL secuenciales** (`PRAGMA user_version`) | Archivos numerados (`001_initial_schema.sql`, etc.) para actualizar la estructura en futuros `.apk` sin perder el historial de ventas. |
| **Motor CSV** | **PapaParse** (`papaparse` + `@types/papaparse`) | Serialización y parseo robusto en UTF-8 (manejo seguro de acentos, comillas y comas en nombres de productos y variantes). |
| **Precisión Monetaria** | **Enteros en centavos (`INTEGER`)** o enteros validados en MXN | Elimina imprecisiones de punto flotante en cortes de caja y reportes de evento. |
| **Fechas** | **ISO 8601 UTC (`TEXT`)** | Ordenamiento cronológico nativo en SQLite y compatibilidad directa con JavaScript/NoSQL. |

### 3.4 Calidad de Código, Pruebas y Entorno de Desarrollo

| Herramienta | Propósito |
| :--- | :--- |
| **Antigravity (VS Code)** | Entorno principal de programación, pruebas y validación responsiva de layouts. |
| **Vitest** | Pruebas unitarias obligatorias sobre reglas críticas: descuento de stock, transacciones fallidas, separación de piezas de evento vs. web y validación CSV. |
| **ESLint + Prettier** | Reglas estrictas de formato y calidad estática (prohibición de `any`, detección de importaciones prohibidas de infraestructura dentro de la UI). |
| **Git + GitHub (Público)** | Control de versiones con Conventional Commits, `.gitignore` blindado (`*.keystore`, `*.jks`, `*.db`, `*.csv`) y **Modo Demo** con datos ficticios para portafolio. |

---

## 4. Diseño Responsivo Mobile-First y Matriz de Dispositivos

La interfaz se construye primero para **360×800 px** (celular a una mano) y se expande progresivamente mediante breakpoints de Tailwind CSS:

| Dispositivo Objetivo | Prioridad | Ancho / Orientación | Patrón de Layout y Ergonomía |
| :--- | :--- | :--- | :--- |
| **Smartphones Android** | **P1 (MVP)** | `< 768px` (Vertical) | Barra de navegación inferior, tarjetas con objetivos táctiles ≥ 48×48 px, carrito en panel deslizable inferior (*Bottom Sheet*). |
| **XPPen Magic Drawing / Note Pad** | **P1 (MVP)** | `768px – 1279px` (Horizontal / Vertical) | Riel lateral compacto + vista dividida (*Split View*): catálogo filtrable a la izquierda y ticket de venta rápida fijo a la derecha; soporte cómodo para lápiz óptico y dedo. |
| **PC / Escritorio (Futuro)** | **P2 (Escalable)** | `>= 1280px` (Horizontal) | Mismo *Split View* con mayor densidad de tabla opcional, soporte `hover:` limpio y atajos de teclado encapsulados sin afectar la experiencia táctil. |

---

## 5. Ruta de Escalabilidad hacia PC (Fase 2 — Sin Reescritura)

Aunque la compilación de escritorio no forma parte de la Fase 1, el stack y la arquitectura permiten activarla en el futuro con impacto mínimo:

| Frontera desacoplada | Implementación Fase 1 (Android / XPPen) | Implementación Fase 2 (PC con Tauri) | Cambios requeridos en UI / Dominio |
| :--- | :--- | :--- | :--- |
| **Empaquetador** | Capacitor (`android/`) | Tauri v2 (`src-tauri/`) | **0%** (reutiliza el mismo `dist/` de Vite) |
| **`IDatabaseAdapter`** | `@capacitor-community/sqlite` | `@tauri-apps/plugin-sql` (SQLite) | **0%** (mismas migraciones `.sql` y consultas) |
| **`IFileTransferAdapter`** | `@capacitor/filesystem` + `share` | `@tauri-apps/plugin-dialog` + `plugin-fs` | **0%** (misma interfaz `exportCsv()`) |
| **`IDeviceFeedbackAdapter`** | `@capacitor/haptics` | Adaptador silencioso (*no-op*) | **0%** |
| **`IPreferencesAdapter`** | `@capacitor/preferences` | `@tauri-apps/plugin-store` | **0%** |

---

## 6. Estructura de Carpetas Base

    src/
    ├── core/
    │   ├── domain/            # Modelos puros (Product, ProductVariant, Promotion, WorkSession, Ticket, SessionCut, Kardex, AppErrorCode)
    │   ├── services/          # Funciones puras (money.ts, promotionEngine.ts, cutCalculator.ts, PapaParse CSV P6.5-C v2, PDFs)
    │   └── ports/             # Contratos (IDatabaseAdapter, IFileTransferAdapter, IDeviceFeedbackAdapter, IPreferencesAdapter, IClock)
    ├── platform/
    │   ├── capacitor/         # Adaptadores reales para Android y XPPen (Fase 1)
    │   ├── web/               # Adaptadores en memoria/navegador para dev en Antigravity y Vitest
    │   └── index.ts           # Factory que resuelve el adaptador según el entorno
    ├── database/
    │   ├── migrations/        # Scripts SQL versionados (001_initial_schema.sql, PRAGMA user_version)
    │   └── repositories/      # Implementación SQL parametrizada usando IDatabaseAdapter
    ├── modules/
    │   ├── pos/               # Venta rápida táctil, multi-ticket, pago mixto, promociones y asistentes de cobro
    │   ├── inventory/         # Consulta, ajustes de stock, promociones, notas de entrada, variantes y semáforo de existencias
    │   ├── partners/          # Puntos de venta terceros (consignación, compra en firme, devoluciones y liquidaciones)
    │   ├── sessions/          # Historial de tickets, fondo inicial/arqueo, cortes por sesión y retención 2 meses
    │   ├── csv-sync/          # Importación Dry-Run (set/delta) y exportación P6.5-C v2
    │   └── settings/          # Comisiones configurables, datos/QR transferencia, Modo Demo y respaldos locales
    ├── shared/
    │   ├── components/        # Botones táctiles, badges de stock, BottomSheet
    │   └── utils/             # Formateadores de MXN y fechas
    └── main.ts

---

## 7. Requisitos del Entorno de Compilación Local (Antigravity)

Para desarrollar el proyecto y generar el instalador `.apk` firmado sin depender de programar en otro IDE:

1. **Node.js (v20 LTS o superior)** y **npm** (o `pnpm`).
2. **Java Development Kit (JDK 21 LTS)** para el motor de compilación Gradle 8.14 / Capacitor 8.
3. **Android SDK** (vía *Android Command-Line Tools* o instalado mediante Android Studio) con `ANDROID_HOME` configurado en las variables de entorno.
4. **Llave de firma local (`.keystore` / `.jks`)** generada una única vez y almacenada **fuera del repositorio** para permitir actualizaciones del `.apk` sobre instalaciones existentes sin borrar la base de datos SQLite.
5. *(Opcional en Fase 2)* **Rust (`rustup`)** y **Build Tools de C++** únicamente cuando se decida habilitar la compilación `.exe` con Tauri.