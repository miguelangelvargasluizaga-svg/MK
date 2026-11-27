# INFRACHECK — Sistema Integral de Relevamiento y Diagnóstico de Infraestructura

Aplicación web progresiva (**PWA Offline-First**) para levantamiento técnico, registro fotográfico sin GPS, mediciones, croquis, evaluación de riesgos (`F-14`), priorización ponderada (`F-15`), auditoría continua y exportación de expedientes (`PDF`, `XLSX`, `CSV`, `DOCX`, `ZIP`) 100% en local mediante **IndexedDB (Dexie.js)** y **Service Worker (Workbox)**.

## Advertencia documental importante (Revisión 02)
En el espacio de trabajo actual no estuvieron adjuntos los 5 archivos externos originales de la Revisión 02:
1. `01_Manual_maestro_Rev02.pdf`
2. `02_Fichas_de_campo_Rev02.pdf`
3. `03_Libro_maestro_relevamiento_Rev02.xlsx`
4. `04_Hojas_de_croquis_Rev02.pdf`
5. `05_Guia_ejemplos_Rev02.pdf`

Por ello, el Catálogo Maestro de las 16 fichas (`F-01` a `F-16`) y sus reglas se implementaron **de forma provisional y explícitamente documentada** a partir de las especificaciones del Prompt Maestro. Consulte `docs/INFORME_AUDITORIA_DOCUMENTAL.md`.

## Requisitos técnicos
- Node.js 20+ y npm 10+
- Navegador moderno con soporte para IndexedDB, Service Workers y Web Crypto (`localhost` o HTTPS)

## Puesta en marcha rápida
```bash
npm install
npm run dev       # Servidor de desarrollo en puerto 3000
npm run build     # Compilación de producción (dist/)
npm run lint      # Verificación TypeScript (tsc --noEmit)
npm test          # Pruebas Vitest
npm run test:node # Pruebas unitarias/integración con node:test
```
En Windows también puede utilizar los scripts de la carpeta `scripts/*.bat`.
