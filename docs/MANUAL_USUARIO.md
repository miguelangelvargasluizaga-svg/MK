# Manual Operativo de Usuario — INFRACHECK

## 1. Flujo recomendado de campo (Fase 1)
1. **Crear o activar Proyecto y Visita** en **Proyectos y visitas** (puede cargar el **Proyecto Demostrativo** aislado en cualquier momento y eliminarlo luego sin afectar datos reales).
2. **Relevamiento guiado**:
   - Inicie la visita con **F-01 Información general**, permisos y servicios.
   - Registre entrevistas por cargo en **F-02** (`ENT-###`).
   - Cree **Unidades de inspección** (`U-###`) indicando sus componentes civiles (edificación, ambiente, estructural, hidrosanitario, eléctrico, gas, obra exterior o necesidad nueva). El sistema sugerirá automáticamente las fichas pertinentes.
   - Registre **Necesidades** (`N-###` / `F-03`) y **Hallazgos** (`H-###`).
3. **Captura de fichas inteligentes (`F-01` a `F-16`)**:
   - Los ejemplos contextuales son solo ayuda y nunca se prellenan como respuestas.
   - Cada campo admite 6 estados: `Completado`, `Pendiente`, `No aplica`, `No verificado`, `No disponible`, `Requiere estudio especializado`.
   - Los valores numéricos vacíos se guardan como `null` (Pendiente), nunca como `0`. Se acepta coma decimal (ej. `3,45`).
   - El autoguardado confirma en verde únicamente cuando IndexedDB confirma la escritura.
4. **Registro fotográfico sin GPS**:
   - Exige confirmación de autorización y revisión de privacidad (sin rostros ni documentos sensibles).
   - La re-codificación en Canvas elimina metadatos EXIF/GPS antes de guardar el `Blob` en IndexedDB.
5. **Calculadora técnica y Croquis (`MED-###` / `CR-###`)**:
   - La calculadora realiza áreas, volúmenes, pendientes y conversiones sin internet y guarda directo en `MED-###` y `F-13`.
   - El editor de croquis exporta SVG, PNG y JSON, manteniendo advertencia explícita cuando no existe escala métrica verificable.
6. **Riesgos (`F-14`)**:
   - Matriz interactiva `5×5` (`1–4 Bajo`, `5–9 Moderado`, `10–16 Alto`, `17–25 Crítico`) más extensión de **Peligro inmediato** que obliga detención de la actividad.
7. **Auditoría antes de retirarse**:
   - Revisa las 16 reglas del motor determinístico y las 11 validaciones de consistencia.
   - Permite aprobar **Cierre provisional justificado** o **Cierre completo** (bloqueado si hay errores documentales).

## 2. Fase 2: Consolidación, Priorización (`F-15`) y Exportación
- Apruebe explícitamente la transición `Fase 1 → Fase 2`.
- Convierta agrupaciones provisionales a **Módulos Confirmados** (`M01`, `M02`) conservando UUIDs y códigos base originales (`F04-001` → `M01-F04-001`).
- Califique **F-15** (1–5 o `Pendiente`); el puntaje final solo aparece cuando el 100% de criterios están evaluados.
- Exporte el expediente completo en **PDF**, **Excel Modalidad A/B**, **CSV seguro**, **Word editable (.docx)** o **ZIP de 12 carpetas**.
