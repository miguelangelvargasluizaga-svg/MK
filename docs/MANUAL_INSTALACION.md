# Manual de Instalación y Despliegue Offline — INFRACHECK

## 1. Instalación en PC (Windows / Linux / macOS)
1. Verifique que Node.js 20+ esté instalado (`node -v`).
2. Ejecute `npm install` (o en Windows haga doble clic en `scripts\INSTALAR_DEPENDENCIAS.bat`).
3. Para compilar la versión final de producción con Service Worker y caché precargada de fuentes y librerías:
   ```bash
   npm run build
   ```
4. Para previsualizar la aplicación compilada localmente:
   ```bash
   npx vite preview --port 3000 --host 0.0.0.0
   ```

## 2. Instalación como PWA en teléfono Android (Google Chrome)
1. Publique o sirva la carpeta `dist/` mediante **HTTPS** (requisito obligatorio de Chrome Android para Service Workers y acceso a cámara) o mediante reenvío de puertos USB con `adb reverse tcp:3000 tcp:3000` apuntando a `http://localhost:3000`.
2. Abra la URL en Google Chrome en el dispositivo Android.
3. Pulse **"Instalar aplicación"** en el banner superior de INFRACHECK o abra el menú `⋮` → **"Instalar aplicación"**.
4. Con conexión todavía activa, abra la aplicación instalada, vaya a **Respaldos y manuales** y confirme que el diagnóstico indique:
   - `IndexedDB: Escritura/lectura verificada`
   - `Service Worker: Activo`
   - `Caché local: > 0 entradas`
5. Active el **Modo Avión**, cierre por completo Chrome/la PWA y vuelva a abrirla desde el ícono del escritorio para confirmar operación offline real antes de salir a campo.

## 3. Instalación en iOS / iPadOS (Safari)
1. Abra la URL HTTPS en Safari.
2. Pulse el botón **Compartir** (`□↑`) → **"Agregar a la pantalla de inicio"**.
3. Abra la aplicación desde el ícono agregado antes de perder cobertura celular.
