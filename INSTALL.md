# Guía de instalación de Jixen (paso a paso)

Esta guía está pensada para cualquier persona, sin conocimientos técnicos, que quiera **instalar o actualizar Jixen** en su televisor, TV Box, Fire TV, celular o tablet.

> [!TIP]
> **¿Qué archivo descargo?**
> | Dispositivo | Archivo | Tamaño aprox. |
> |---|---|---:|
> | **Android TV, Google TV, Fire TV, celular o tablet** | [`Jixen.apk`](https://github.com/BryanFloresAvila/xuper-tizen-tv/releases/download/v1.0.0/Jixen.apk) | ~8 MB |
> | **Samsung Smart TV (Tizen)** | [`Jixen-unsigned.wgt`](https://github.com/BryanFloresAvila/xuper-tizen-tv/releases/download/v1.0.0/Jixen-unsigned.wgt) | ~2.2 MB |
> | **LG Smart TV (webOS)** | [`Jixen.ipk`](https://github.com/BryanFloresAvila/xuper-tizen-tv/releases/download/v1.0.0/Jixen.ipk) | ~2.1 MB |
>
> Puedes ver siempre la última versión en la sección de [Releases](https://github.com/BryanFloresAvila/xuper-tizen-tv/releases/latest).

---

## 1. Instalar en Android (TV, Google TV, Fire TV, celular o tablet)

Un solo archivo (`Jixen.apk`) sirve para todos los dispositivos Android modernos y antiguos.

### En celular o tablet Android
1. Toca el enlace para descargar **`Jixen.apk`**.
2. Cuando termine la descarga, toca el archivo para abrirlo.
3. Si Android muestra un aviso de seguridad, toca **Ajustes** y activa **Permitir desde esta fuente**.
4. Vuelve atrás y pulsa **Instalar**.
5. ¡Listo! Abre **Jixen** desde tu pantalla de inicio.

### En Android TV, Google TV o Fire TV
1. Instala la app gratuita **Downloader** (o un explorador de archivos) desde la tienda de tu TV.
2. En **Downloader**, escribe o pega el enlace de descarga de **`Jixen.apk`** (o copia el archivo mediante USB / red local).
3. Si te lo pide, permite a **Downloader** instalar apps desconocidas:
   - **Android TV / Google TV:** *Ajustes → Aplicaciones → Seguridad y restricciones → Fuentes desconocidas*.
   - **Fire TV:** *Configuración → Mi Fire TV → Opciones para desarrolladores → Instalar apps desconocidas*.
4. Pulsa **Instalar** y luego **Abrir**.
5. Usa las **flechas** y el botón **OK** del control remoto para navegar (o toca la pantalla en celulares/tablets).

---

## 2. Instalar o actualizar en Samsung Smart TV

1. Descarga **`Jixen-unsigned.wgt`** en una computadora.
2. Activa el **Modo Desarrollador** en tu Samsung TV:
   - Abre la app **Apps**.
   - Con el control remoto, escribe **`12345`**.
   - Activa **Developer Mode**, escribe la IP de tu computadora, pulsa **OK** y reinicia el televisor.
3. Instala el archivo `Jixen-unsigned.wgt` usando Tizen Studio o tu instalador habitual de TV Samsung (por ejemplo, Wits / sdb).
4. Abre **Jixen** desde la lista de aplicaciones.

> [!IMPORTANT]
> **Si ya tenías una versión anterior instalada en tu Samsung TV:**
> Al instalar la versión nueva encima de la anterior, el proceso interno de la versión vieja puede seguir abierto en segundo plano y hacer que Jixen diga que *el servicio no responde*.
>
> **Solución (tarda 15 segundos):**
> 1. **Reinicia el televisor una vez**: mantén presionado el botón de **Encendido** del control remoto hasta que aparezca el logo de Samsung, **o** desconecta la TV de la corriente durante **10 segundos** y vuélvela a conectar.
> 2. Vuelve a abrir **Jixen**. ¡Listo!
>
> *(Nota: actualizar Jixen **no borra ni afecta** otras aplicaciones que ya tengas instaladas en tu televisor.)*

---

## 3. Instalar o actualizar en LG Smart TV

1. Descarga **`Jixen.ipk`** en tu computadora.
2. Instala la app gratuita **Developer Mode** desde la tienda de LG en tu televisor, inicia sesión con tu cuenta de LG y activa **Dev Mode Status**.
3. Abre **webOS Dev Manager** (o Ares CLI) en tu computadora, conecta tu televisor LG usando la *passphrase* que muestra la pantalla de la TV.
4. Pulsa **Install .ipk** y selecciona **`Jixen.ipk`**.
5. Si ya tenías una versión anterior de Jixen, puedes instalarla encima sin problemas; solo cierra y vuelve a abrir la app.

---

## Preguntas frecuentes

### ¿Tengo que reinstalar la app cada vez que cambian los canales o servidores?
**No.** Jixen se sincroniza automáticamente en segundo plano cada 6 horas y al abrirse, actualizando canales, configuración y catálogo sin que tengas que volver a instalar nada.

### ¿Instalar la versión nueva rompe otras apps que ya tengo en mi TV?
**No.** Jixen usa sus propios puertos internos exclusivos y no interfiere con ninguna otra aplicación instalada en Samsung, LG ni Android.

### En Android me sale "Archivo no confiable" o "App bloqueada por Play Protect"
Es normal al instalar apps fuera de Google Play Store. Pulsa **Más detalles → Instalar de todos modos**. Jixen se compila automáticamente de forma pública y verificada desde este repositorio.

### ¿Por qué el archivo de Android pesa ~8 MB y el de Samsung/LG ~2 MB?
Los televisores Samsung y LG ya incluyen parte del sistema que necesita la app; en Android va todo integrado en Kotlin nativo (sin librerías pesadas extra) para que arranque rápido y use poca memoria incluso en TV Sticks básicos.

### Después de actualizar en Samsung TV no cargan los canales
Reinicia el televisor una vez (mantén pulsado el botón de encendido del control hasta ver el logo, o desenchufa la TV 10 segundos). Eso cierra el servicio anterior y arranca el nuevo automáticamente.
