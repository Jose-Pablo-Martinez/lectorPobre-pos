## Descripción del cambio

<!-- Explica brevemente qué cambia y por qué es necesario -->

## Requisito(s) relacionado(s)

- **ERS (`RF` / `RNF` / `RC`):** 
- **Pruebas asociadas (`UT` / `IT-DB` / `ST` / `SEC`):** 

## Tipo de cambio

- [ ] `feat`: Nueva funcionalidad
- [ ] `fix`: Corrección de bug
- [ ] `refactor`: Refactorización (sin cambio funcional)
- [ ] `test`: Adición o actualización de pruebas
- [ ] `perf`: Optimización de rendimiento
- [ ] `docs`: Documentación
- [ ] `ci`: Integración continua / workflows
- [ ] `chore`: Configuración, dependencias o release

## Checklist de Calidad y Arquitectura

### Estándares e Idioma
- [ ] Todo el código nuevo (archivos, símbolos, SQL, tests) está en **inglés** y los comentarios / JSDoc / UI están en **español**
- [ ] Se agregó JSDoc con `@satisfies` a las funciones, servicios y tipos públicos nuevos
- [ ] No se introdujo `any` en TypeScript ni `v-html` en componentes Vue

### Frontera Hexagonal, Datos y Seguridad
- [ ] Ningún archivo fuera de `src/platform/` importa `@capacitor/*` ni `@tauri-apps/*` (`RNF-10`)
- [ ] Todas las consultas SQL usan placeholders parametrizados (`?`), aritmética monetaria en centavos enteros MXN (`RNF-05`, `RNF-06`) y `UNIQUE (ticket_id, variant_id)` en `ticket_items`
- [ ] Si se modificó el contrato CSV: cumple `P6.5-C` v2 (`sanity_id,variant_key,sku,slug,stock,precio,activo,updated_at,motivo`), Dry-Run y anti-*CSV Formula Injection*
- [ ] Si se modificó el esquema SQLite: se creó una nueva migración secuencial con `PRAGMA user_version` sin perder datos previos (`RNF-07`)
- [ ] No se incluyeron archivos `.keystore`, `.jks`, `.db`, `.sqlite` ni `.csv` reales del negocio (`SEC-01`)
- [ ] Control de versiones: `CHANGELOG.md` actualizado si aplica y etiquetas recomendadas según `.github/release.yml`

### Verificación Local (Obligatoria antes de merge)
- [ ] `pnpm exec vue-tsc --noEmit` pasa con 0 errores
- [ ] `pnpm lint` pasa con 0 errores (incluyendo `no-restricted-imports`)
- [ ] `pnpm run test:coverage` pasa en verde (unitarias + integración SQLite real con `better-sqlite3`, `>= 90 %` `src/core/`, `>= 85 %` `src/database/`)
- [ ] `pnpm build` compila sin errores
- [ ] Calidad estática validada (`0` issues SonarCloud, `< 1 %` duplicación)
- [ ] *(Si aplica UI)* Validado contra `.agents/skills/pos-ui-ux-quality/SKILL.md` en móvil (`360×800`) y tableta XPPen (`1024×768`) con targets `>= 48×48 px` (CTA `>= 56 px`), `tabular-nums` y cero emojis

## Evidencia / Capturas (opcional)

<!-- Agrega capturas en celular/XPPen, resultados de cobertura o evidencia de UAT -->