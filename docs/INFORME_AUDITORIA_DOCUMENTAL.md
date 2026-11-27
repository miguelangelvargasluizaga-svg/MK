# Informe de Auditoría Documental — Revisión 02

## 1. Estado real de los archivos fuente externos
Al inspeccionar íntegramente el repositorio de trabajo, **no estuvieron adjuntos ninguno de los 5 documentos externos de la Revisión 02**:

| Archivo esperado | Estado real | Impacto en la implementación | Base provisional adoptada |
| :--- | :--- | :--- | :--- |
| `01_Manual_maestro_Rev02.pdf` | **No adjunto** | No se pudo contrastar la redacción literal de definiciones operativas ni anexos impresos del manual. | Estructurado conforme a los requisitos técnicos del Prompt Maestro (§§ 8–18). |
| `02_Fichas_de_campo_Rev02.pdf` | **No adjunto** | No se pudo verificar campo por campo el texto exacto o diagramación impresa de cada ficha original. | Catálogo Maestro `src/schemas/forms/catalog.ts` (`F-01` a `F-16`) construido desde § 8, § 16 y § 17 del Prompt Maestro. |
| `03_Libro_maestro_relevamiento_Rev02.xlsx` | **No adjunto** | No se pudieron leer nombres exactos de pestañas, columnas ni listas de validación del Excel maestro. | Exportación ExcelJS Modalidad A (16 hojas `F-01..F-16`) y Modalidad B (base consolidada + fórmulas) generadas desde el Catálogo Maestro. |
| `04_Hojas_de_croquis_Rev02.pdf` | **No adjunto** | No se pudo verificar el cajetín gráfico ni simbología literal de las hojas impresas de croquis. | Editor de croquis `CR-###` (`SketchEditorPage.tsx`) con herramientas de planta/corte, cotas y exportación SVG/PNG/JSON. |
| `05_Guia_ejemplos_Rev02.pdf` | **No adjunto** | No se pudieron importar textualmente los ejemplos ficticios originales de llenado. | Ejemplos de ayuda contextual redactados con terminología de construcción boliviana (calamina, ladrillo 6H, viga cadena, tablero TDG) y proyecto demostrativo aislado (`demoSeed.ts`). |

## 2. Arquitectura de actualización futura
Toda la definición de las 16 fichas (`F-01` a `F-16`) está centralizada en:
- `src/schemas/forms/formsPart1.ts` (`F-01` a `F-08`)
- `src/schemas/forms/formsPart2.ts` (`F-09` a `F-16`)
- `src/schemas/forms/catalog.ts` (exporta `MASTER_FORM_CATALOG` y `MISSING_REV02_DOCUMENTS`)

Cuando el usuario adjunte los 5 archivos reales de la Revisión 02, basta actualizar dichos esquemas manteniendo los `fieldId` o agregando una migración controlada de Dexie para incorporar la redacción literal exacta sin reescribir la interfaz ni los exportadores.
