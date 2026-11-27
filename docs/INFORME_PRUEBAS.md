# Informe de Pruebas y Verificación — INFRACHECK

## 1. Pruebas automatizadas ejecutadas en entorno local

| Suite | Comando | Resultado | Cobertura verificada |
| :--- | :--- | :--- | :--- |
| TypeScript (`tsc --noEmit`) | `npm run lint` | **Aprobado (0 errores)** | Tipado estricto de los 24 almacenes Dexie, esquemas F-01..F-16, motor de reglas, exportadores y UI. |
| Compilación Producción + PWA | `npm run build` | **Aprobado** | Bundle Vite + Workbox Service Worker + manifiesto PWA + íconos y fuentes locales `@fontsource`. |
| Suite Vitest | `npm test` | **5/5 aprobadas** | Matriz F-14 (`P=3, S=4 => 12 Alto` + peligro inmediato), F-15 (`[4,4,3,5,4,null] => 71/100, 10% pend., final null`), decimales españoles/`null`, 16 fichas + 5 docs faltantes, sanitización CSV y AES-GCM. |
| Suite `node:test` | `npm run test:node` | **10/10 aprobadas** | Codificación única (`INF-###`, `M01-F04-001`), fórmulas de ingeniería, 25 combinaciones F-14, motor de 16 reglas, auditoría continua, SHA-256 + detección de corrupción/clave errónea, generación binaria real de PDF (`%PDF`), Excel Modalidad A/B (`PK`), CSV seguro, Word DOCX (`PK`) y ZIP 12 carpetas (`PK`). |

## 2. Verificación en navegador real (Chromium headless vía Playwright CLI)
- **URL verificada**: `http://localhost:3000` en escritorio (`1440×900`) y móvil (`390×844`), modo claro y modo oscuro, con **0 errores de consola**.
- **Persistencia IndexedDB tras recarga**: Carga del proyecto demostrativo `INF-DEMO-001` (`2` unidades, `2` necesidades, `4` fichas, `1` foto, `1` medición, `1` croquis, `1` riesgo, `1` pendiente) y verificación tras `page.reload()` sin pérdida de registros.
- **Defecto detectado y corregido durante verificación visual**: Se detectó una condición de carrera entre montajes simultáneos de `usePWAStatus()` usando la misma clave temporal `'__offline_probe__'` en IndexedDB al recargar; se corrigió generando un ID único por sonda en `src/database/storageHealth.ts` y se re-verificó su desaparición en la ronda 2.
- **Módulos comprobados en navegador**: Matriz F-14 (`P=3, S=4 => 12 Alto`), Priorización F-15, Calculadora decimal española (`4,50 × 3,20 = 14,4 m²`), Editor de croquis, Auditoría antes de retirarse, Exportador y Respaldos/Auditoría documental Rev.02.

## 3. Pruebas NO ejecutadas en este entorno (requieren dispositivo físico)
- **No se probó en un teléfono Android físico ni iOS físico** en esta sesión, porque el entorno de ejecución es un contenedor Linux sin dispositivo móvil conectado.
- Para validar la instalación PWA en Android físico, captura con cámara trasera real y modo avión en terreno, siga paso a paso `docs/MANUAL_INSTALACION.md`.
