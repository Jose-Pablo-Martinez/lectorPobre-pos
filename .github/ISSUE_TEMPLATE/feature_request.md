---
name: Solicitud de Funcionalidad / Mejora
about: Propón una mejora alineada al alcance de lectorpobre-pos (offline-first)
title: 'feat(<scope>): <descripción breve de la mejora>'
labels: enhancement
assignees: ''
---

## Resumen de la propuesta
<!-- Describe la necesidad o mejora desde la perspectiva del operador en bazar/evento. -->

## Requisito / Trazabilidad ERS
- **Referencia (`RF` / `RNF` / `RC`):** 

## Verificación de alcance estricto
Confirma que la propuesta **NO** introduce elementos fuera de alcance:
- [ ] No agrega login, contraseñas ni roles (`RF-27`)
- [ ] No agrega impresión térmica ESC-POS ni Bluetooth (`RF-15`)
- [ ] No conecta a pasarelas bancarias ni SDK directo de Sanity desde el `.apk`
- [ ] No agrega buscador libre dentro del ticket activo (`RF-07`)

## Criterios de aceptación esperados
- [ ] Funciona 100 % offline en SQLite local (`lectorpobre_prod.db`)
- [ ] Cumple ergonomía táctil (`>= 48×48 px`, `tabular-nums`, sin emojis en UI)
