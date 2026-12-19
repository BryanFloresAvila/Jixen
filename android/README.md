# Jixen for Android (TV, Google TV, Fire TV & Mobile/Tablet)

Universal Android shell (`app.jixen.media`) that reuses 100% of Jixen's Dark OLED web UI, Node.js `service/` layer, and Rust WebAssembly core (`jixen_core.wasm`).

## Architecture

- **Embedded Node.js Runtime (`NodeRuntime.kt` + `cpp/native-lib.cpp`)**: Bundles `nodejs-mobile` v18.20.4 (`libnode.so`) and executes `assets/service/index.js` in-process on `http://127.0.0.1:18550` with `JIXEN_DATA_DIR` pointed to app-private `filesDir/jixen-data`.
- **Local Asset Server (`LocalAssetServer.kt`)**: Serves `assets/web/` from `http://127.0.0.1:18551` (ephemeral fallback) into a fullscreen transparent `WebView`, keeping `Origin` inside the service allowlist and preserving `localStorage`.
- **Hardware Video Engine (`ExoPlayerController.kt`)**: AndroidX Media3 ExoPlayer (`1.5.1`, HLS + progressive/MPEG-TS + MediaCodec) rendered on a `PlayerView` behind the transparent `WebView`, controlled via `window.JixenAndroidPlayer` inside `js/native-player.js`, with automatic fallback to HTML5 `<video>` + `hls.js`.
- **Universal Launcher & Input**: Declares both `CATEGORY_LEANBACK_LAUNCHER` (with 320×180 vector `tv_banner.xml`) and `CATEGORY_LAUNCHER` (adaptive icon + PNG fallback), with D-Pad, Back, Media, Channel, numeric key mapping, and touch support.

## Building

From the repository root:

```bash
# Sync web & service assets only (fast, no Android SDK required)
python3 scripts/build_apk.py --sync-assets-only

# Download nodejs-mobile v18.20.4 (cached in android/.cache/) and build release APK
python3 scripts/build_apk.py --out Jixen.apk

# Build debug APK or custom ABIs
python3 scripts/build_apk.py --debug --abis arm64-v8a --out Jixen-debug.apk
```

Requires JDK 17, Gradle 8.11.1, Android SDK (API 35), NDK, and CMake 3.22.1.

## Release Signing (Optional)

When all four environment variables are present, `app/build.gradle.kts` signs the release APK with your keystore; otherwise it falls back to the debug keystore so the APK remains directly installable:

- `JIXEN_KEYSTORE_PATH`
- `JIXEN_KEYSTORE_PASSWORD`
- `JIXEN_KEY_ALIAS`
- `JIXEN_KEY_PASSWORD`

## Installing via ADB

```bash
# Android TV / Google TV / Fire TV / Phone / Tablet
adb install -r Jixen.apk
```
