# Manual de Respaldo y Restauración Segura — INFRACHECK

## 1. Principio de resguardo
Todos los datos viven localmente en **IndexedDB (`InfraCheckDB`)**. Si se borra la caché del sitio desde ajustes del navegador, la información sin respaldo externo se perderá. Por ello:
- El sistema muestra un recordatorio de **Respaldo pendiente** según el intervalo configurado.
- Antes de retirarse de sitio, descargue siempre un respaldo portable.

## 2. Tipos de respaldo portable
En **Respaldos y manuales** puede generar respaldos de:
- **Base completa del dispositivo**
- **Proyecto activo**
- **Visita activa**

Cada archivo `.infracheck.json` contiene:
- Cabecera con versión de esquema (`dbSchemaVersion: 2`), versión del catálogo y manifiesto de conteo de registros.
- Firma de integridad **SHA-256** calculada sobre el bloque `data` completo (incluyendo fotografías y croquis serializados).
- **Cifrado opcional AES-GCM (256 bits) con derivación PBKDF2-SHA256 (120.000 iteraciones)** generando extensión `.infracheck.enc.json`.

> **Advertencia crítica:** si olvida la contraseña de un respaldo cifrado, no existe recuperación posible ni clave maestra oculta.

## 3. Protocolo de restauración segura (10 pasos)
1. Seleccione el archivo `.infracheck.json` o `.infracheck.enc.json`.
2. Si está cifrado, ingrese la contraseña para descifrarlo en memoria.
3. El inspector recalcula el hash **SHA-256** y rechaza automáticamente cualquier archivo corrupto o editado manualmente.
4. Revise el manifiesto (cantidad de proyectos, visitas, fichas, fotos, croquis, riesgos) y las colisiones de UUID o códigos detectadas.
5. Elija la estrategia de importación:
   - **Omitir duplicados:** conserva los registros locales actuales y solo agrega nuevos.
   - **Sobrescribir coincidentes:** actualiza los registros locales cuyos UUID coincidan con el respaldo.
6. La importación se ejecuta dentro de una transacción atómica de IndexedDB y registra el evento en `changeHistory`.
