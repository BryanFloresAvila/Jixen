# Jixen for Android (TV, Google TV, Fire TV & Mobile/Tablet)

Lightweight universal Android app (`app.jixen.media`, **~4–6 MB**, zero `libnode.so`, zero NDK/C++) built with **Clean Architecture** in native Kotlin, reusing 100% of Jixen's Dark OLED web UI (`index.html`, `css/`, `js/`).

## Architecture

```text
app/src/main/java/app/jixen/media/
├── JixenApplication.kt        # Application entry owning AppContainer lifecycle
├── di/AppContainer.kt         # Dependency graph wiring domain -> data -> server
├── domain/                    # Pure Kotlin (zero android.* imports, JVM-testable)
│   ├── model/                 # Catalog, Live, Session & Diagnostic immutable models
│   ├── crypto/                # PortalCipher (3DES-ECB/MD5/Base64URL) & LiveStreamSigner (signO3)
│   ├── parser/                # M3uParser (#EXTINF / #EXTGRP)
│   ├── security/              # SsrfGuard (IPv4/IPv6/hex-mapped) & OriginValidator
│   ├── hls/                   # HlsManifestRewriter (child URLs, 24/7 trim, monotonic sequence)
│   └── repository/            # Catalog, Live, Session & Config repository interfaces
├── data/
│   ├── storage/               # JsonFileStore (atomic file persistence)
│   ├── diagnostics/           # ErrorRingBuffer (cap 50 + secret redaction)
│   ├── config/                # PortalConfigStore (6h remote-config sync) & SeedStore
│   ├── network/               # DohDnsResolver, HttpClientFactory & NetworkDiagnosticsRunner
│   └── portal/                # PortalApiClient, SessionManager, TvPlusResolver, MovieZoneFallback, PortalCatalogRepository
├── server/
│   ├── LocalAssetServer.kt    # Loopback static UI server (127.0.0.1:18551)
│   ├── MediaProxyServer.kt    # Loopback stream/HLS/subtitle/image proxy w/ CacheFly SNI & SSRF guard
│   └── LocalRpcServer.kt      # Loopback JSON-RPC bus (127.0.0.1:18560) matching service/index.js
├── player/
│   └── ExoPlayerController.kt # Hardware AndroidX Media3 ExoPlayer (HLS/TS/MP4)
└── presentation/
    ├── MainActivity.kt        # Fullscreen PlayerView + transparent WebView host
    ├── RemoteKeyMapper.kt     # Pure Android KeyEvent -> JS remote key mapper
    └── WebViewBridge.kt       # @JavascriptInterface bridges (JixenAndroid + JixenAndroidPlayer)
```

> **Samsung (`.wgt`) & LG (`.ipk`) remain untouched:** they continue using `service/` (Node.js + `jixen_core.wasm`).

## Building & Testing

From the repository root:

```bash
# Sync shared web UI + seeds fallback only (no Android SDK required)
python3 scripts/build_apk.py --sync-assets-only

# Run pure Kotlin JVM unit tests (includes Node.js signO3 & 3DES parity vectors)
gradle -p android :app:testDebugUnitTest --no-daemon

# Build lightweight universal release APK (~4–6 MB)
python3 scripts/build_apk.py --out Jixen.apk

# Build debug APK
python3 scripts/build_apk.py --debug --out Jixen-debug.apk
```

Requires JDK 17, Gradle 8.11.1, and Android SDK (API 35). **No NDK or CMake needed.**

## Release Signing (Optional)

When all four environment variables are set, `app/build.gradle.kts` signs the release APK with your keystore; otherwise it falls back to the debug keystore so the APK remains directly installable:

- `JIXEN_KEYSTORE_PATH`
- `JIXEN_KEYSTORE_PASSWORD`
- `JIXEN_KEY_ALIAS`
- `JIXEN_KEY_PASSWORD`

## Installing via ADB

For non-technical step-by-step instructions (Android TV, Google TV, Fire TV, phones/tablets, Samsung & LG), see [../INSTALL.md](../INSTALL.md).

```bash
adb install -r Jixen.apk
```
