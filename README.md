# XuperMH para Samsung Tizen TV

Adaptación de XuperTV / XuperMH para televisores Samsung Smart TV (Tizen OS 3.0 – 9.0+) con inicio automático del servicio local, proxy de streaming compatible con hardware Tizen y **sistema de auto-actualización en 3 capas** diseñado para usuarios no técnicos.

## Arquitectura de Auto-Actualización (Cero Intervención)

1. **Refresco silencioso en la TV (`js/tizen-shim.js`):**
   - Cada 60 minutos (cuando no hay reproducción activa) y al volver a abrir/despertar la TV tras más de 30 minutos, recarga silenciosamente la configuración remota (`refreshConfig`) y sincroniza el catálogo completo (películas, series y canales en vivo).
   - Incluye reintento transparente si el servicio local tarda al despertar.
2. **Configuración remota en caliente (`service/remote-config.js` + `service/magis.js`):**
   - Al arrancar y cada 6 horas, el servicio en segundo plano descarga [`remote-config.json`](https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/remote-config.json) (con espejo en jsDelivr y caché persistente en la TV).
   - Actualiza en caliente `HOSTS`, `KEY_HEX`, `APK_VERSION`, salts, `ROOT_CODES` y fuentes de semillas (`seeds.json`) **sin reinstalar la app** si el proveedor cambia de protocolo o servidores.
3. **Sincronización automática en GitHub Actions (`.github/workflows/auto-sync.yml`):**
   - Cada 6 horas (`0 */6 * * *`) o manualmente (`workflow_dispatch`), `scripts/sync_upstream.py` sincroniza semillas vivas (`seeds.json`, `service/seeds-fallback.json`) y parámetros del protocolo desde upstream, y `scripts/build_wgt.py` genera `XuperMH-unsigned.wgt` adjuntándolo en **GitHub Releases**.

## Estructura

- `index.html`, `js/`, `data/`, `config/`: Interfaz web TV y puente Tizen (`js/tizen-shim.js`).
- `css/`: Arquitectura modular CSS con `@layer` (`main.css` como entrada única), tokens (`tokens.css`), base (`base.css`), componentes (`components/buttons.css`, `components/cards.css`), pantallas (`screens/*.css` con Flexbox/CSS Grid en `rem`) y estados (`states.css`), con **0 `!important`** y la capa legacy (`style.css`, `ui-refresh.css`, `clean.css`) aislada en `@layer legacy`.
- `service/`: Servicio Node.js (`tizen-entry.js`, `index.js`, `magis.js`, `remote-config.js`, `proxy.js`, `des3-shim.js`, `dnsx.js`) con allowlist de `Origin` en APIs locales y protección SSRF en el proxy de imágenes.
- `scripts/sync_upstream.py`: Sincroniza semillas, protocolo y manifiestos (`version.json`, `manifest.json`).
- `scripts/build_wgt.py`: Empaqueta `XuperMH-unsigned.wgt` sin incluir secretos ni archivos de desarrollo.
- `scripts/dev_emulator.py`: Emulador web local/LAN a pantalla completa (mando flotante, modo trackpad transparente y modo limpio + remux fMP4 HLS para Safari) para pruebas en iPad/iPhone/navegador sin desplegar `.wgt` (excluido del empaquetado).
- `.github/workflows/auto-sync.yml`: Workflow automático cada 6 horas + publicación de Releases.

## Instalación en TV Samsung

1. Descarga `XuperMH-unsigned.wgt` desde [GitHub Releases](https://github.com/BryanFloresAvila/xuper-tizen-tv/releases/latest).
2. Fírmalo para el DUID de tu TV e instálalo con **Apps2Samsung** o **TV-Store**:
   ```bash
   apps2samsung-cli sign XuperMH-unsigned.wgt -o XuperMH.wgt --duids <TU_DUID> --partner --samsung-cert
   apps2samsung-cli install XuperMH.wgt --ip <IP_TV>
   ```

## Disparo manual del workflow

Puedes actualizar semillas, `remote-config.json` y el `.wgt` en cualquier momento desde la pestaña **Actions -> auto-sync -> Run workflow** en GitHub o ejecutando:
```bash
gh workflow run auto-sync.yml -R BryanFloresAvila/xuper-tizen-tv
```
