<p align="center">
  <img src="images/jixen-logo.svg" alt="Jixen Media Player" width="680" />
</p>

<h3 align="center">Fast, minimal Dark OLED media player engineered for Smart TVs &amp; remote control navigation.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-3B82F6?style=flat-square" alt="Version 1.0.0" />
  <img src="https://img.shields.io/badge/UI-Dark%20OLED-08090C?style=flat-square&logoColor=F5F6FA" alt="Dark OLED UI" />
  <img src="https://img.shields.io/badge/core-Rust%20WASM-101218?style=flat-square&logo=rust&logoColor=3B82F6" alt="Rust WASM Core" />
  <img src="https://img.shields.io/badge/deps-zero%20npm-22C55E?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/CSS-%40layer%20%7C%200%20!important-3B82F6?style=flat-square" alt="Modular CSS" />
</p>

---

## Overview

**Jixen** is a lightweight, zero-dependency Smart TV media player designed around a true OLED dark palette, crisp D-Pad focus affordances, low memory footprint, and an embedded local Node.js streaming service backed by a Rust WebAssembly core.

> **¿Solo quieres instalar la app?** Consulta la [Guía de instalación paso a paso en español (INSTALL.md)](INSTALL.md) para **Android** (`Jixen.apk`), **Samsung TV** (`Jixen-unsigned.wgt`) y **LG TV** (`Jixen.ipk`).

---

## Key Features

- **Live TV Experience:** Instant channel boot cache, quick single-click preview, double-OK fullscreen transition, numeric zap OSD, favorites, and low-latency HLS switching.
- **On-Demand & Series:** Adaptive detail grid layout, season selector, episode progress resume, continue-watching history, and fast live search.
- **Hybrid Playback Engine:** Native hardware playback pipeline with automatic HLS adaptive fallback tuned for memory-constrained TV hardware (`10–12s` buffer / `4–6s` back-buffer).
- **Rust WebAssembly Core (`rust/jixen-core`):** Hardware-agnostic `wasm32` module accelerating 3DES-ECB (`~13x` faster than pure JS), M3U playlist parsing, and search scoring.
- **Resilient Networking:** Built-in DNS-over-HTTPS (DoH) resolution, automatic failover across CDN endpoints, and background remote configuration sync every 6 hours.
- **Observability & Diagnostics:** Dual bounded error ring buffers (`JixenDiag` on the frontend and `service/error-ring.js` with secret redaction on the backend) surfaced directly inside the **Diagnóstico** panel.
- **Hardened Local Architecture:** Strict `Origin` allowlist on local RPC APIs (`127.0.0.1:18560` & `127.0.0.1:8920`), full IPv4/IPv6/IPv4-mapped-hex SSRF protection on the image proxy, HTML escaping on dynamic DOM sinks, CSP without `'unsafe-eval'`, and zero Node deprecation warnings (`[DEP0005]` / `[DEP0169]`).
- **Modular OLED CSS:** Clean `@layer` cascade (`tokens`, `base`, `components`, `screens`, `states`) using responsive `rem` units and **`0` `!important`** declarations.
- **Lazy Snapshot Loading:** Offline fallback catalog (`data/portal.json`) is fetched only when needed — zero startup parse cost during normal online boot.

---

## Design System

Jixen follows a minimal **Dark OLED Specification** engineered to prevent burn-in and maximize readability from living-room viewing distances.

| Token | Swatch | Hex | Role |
|---|---|---|---|
| **OLED Base** | `■` | `#08090C` | Primary app canvas & deep black background |
| **Surface** | `■` | `#101218` | Elevated cards, drawers, and rails |
| **Electric Blue** | `■` | `#3B82F6` | Active D-Pad focus ring & primary brand accent |
| **Live Red** | `■` | `#E50914` | Live broadcast badge & active status indicator |
| **White Ink** | `■` | `#F5F6FA` | Primary typography & crisp iconography |

<p align="center">
  <img src="images/jixen-icon.svg" alt="Jixen App Icon" width="128" />
</p>

---

## Architecture & Project Structure

```text
.
├── index.html                  # App shell (no inline ES5 polyfills)
├── config.xml                  # Widget manifest (v1.0.0, JixenTV001)
├── icon.png                    # 512x512 app icon
├── images/
│   ├── jixen-logo.svg          # Horizontal hero lockup
│   ├── jixen-icon.svg          # Vector app icon
│   ├── icon.png                # 192x192 icon
│   └── logo-mark.png           # 256x256 transparent JX monogram
├── config/
│   └── api.js                  # Runtime API & local bus configuration
├── css/
│   ├── main.css                # @layer entrypoint
│   ├── tokens.css              # Design tokens & spacing/type scale
│   ├── base.css                # Reset & typography defaults
│   ├── components/             # Buttons, pills, cards
│   ├── screens/                # Welcome, Home, Live, Detail, Player, Search, Settings
│   └── states.css              # Focus, active, and native-plane states
├── js/
│   ├── boot.js                 # Device info shim & JixenDiag error ring
│   ├── platform-bridge.js      # Local RPC bridge, remote keys & auto-sync trigger
│   ├── html-safe.js            # HTML escaping helper
│   ├── portal-loader.js        # Lazy JSON snapshot loader
│   ├── native-player.js        # Hardware media engine adapter
│   ├── hls-bridge.js           # Adaptive HLS wrapper tuned for TV RAM
│   └── app.js                  # Readable formatted application core
├── data/
│   ├── catalog.js              # Lightweight fallback catalog
│   └── portal.json             # On-demand offline snapshot
├── service/
│   ├── entry.js                # Service bootstrap & DES3 compatibility hook
│   ├── index.js                # RPC method registry & local HTTP API (8920)
│   ├── local-bus.js            # Zero-dependency RPC bus (18560) w/ Origin allowlist
│   ├── provider.js             # Catalog, session & seed resolver
│   ├── proxy.js                # Stream & image proxy w/ IPv4/IPv6 SSRF guard
│   ├── dnsx.js                 # DNS-over-HTTPS resolver
│   ├── netdiag.js              # Network diagnostics probes
│   ├── ts-indexer.js           # MPEG-TS keyframe/HLS indexer
│   ├── url-compat.js           # WHATWG URL wrapper (zero [DEP0169] warnings)
│   ├── error-ring.js           # Bounded service error log w/ secret redaction
│   ├── remote-config.js        # Hot remote configuration sync
│   ├── wasm-bridge.js          # Rust WASM loader & bridge
│   └── wasm/jixen_core.wasm    # Compiled wasm32 core
├── rust/
│   └── jixen-core/             # Rust crate (3DES-ECB, M3U parser, search scorer)
├── android/
│   ├── app/src/main/java/      # Native Kotlin Clean Architecture (domain, data, server, player, presentation, di)
│   ├── app/src/main/res/       # TV banner, adaptive launcher icons & network config
│   ├── app/src/test/           # Pure Kotlin JVM unit tests (3DES, signO3, SSRF, M3U, HLS)
│   └── README.md               # Android TV & mobile build guide
├── scripts/
│   ├── dev_emulator.py         # Fullscreen LAN TV emulator w/ floating remote & trackpad
│   ├── build_wgt.py            # Deterministic Jixen-unsigned.wgt packager
│   ├── build_ipk.py            # Deterministic Jixen.ipk multi-platform packager
│   ├── build_apk.py            # Lightweight universal Android APK builder (~4–6 MB native Kotlin)
│   ├── sync_upstream.py        # Automated seed & protocol config updater
│   ├── format_js.js            # Token-verified JS formatter
│   ├── test_ci.js              # Unified CI verification suite
│   └── test_wasm_and_service.js# Rust WASM parity & benchmark runner
└── .github/workflows/
    ├── ci.yml                  # Push/PR verification pipeline (WGT, IPK & APK)
    └── auto-sync.yml           # Scheduled sync, WASM build & Release publisher
```

---

## Local & LAN Development Emulator

Test changes directly from a phone, tablet, or desktop browser without building or deploying a TV package:

```bash
python3 scripts/dev_emulator.py --lan --port 8080
```

- **Fullscreen stage (`100dvw × 100dvh`)** with auto-hiding top-right toolbar.
- **Floating draggable D-Pad remote**, **transparent gesture trackpad**, and **clean mode**.
- Built-in reverse proxy to the local Node service (`127.0.0.1:18560`), live client log viewer, and screenshot helper.

---

## Verification & CI

Every push and pull request runs two zero-dependency test suites:

```bash
node scripts/test_ci.js
node scripts/test_wasm_and_service.js
```

`test_ci.js` verifies:
- `node --check` syntax across all JS sources.
- Modular CSS audit (`0` `!important`, balanced braces, valid `@import` graph).
- Security invariants (`0` `new Buffer(`, no `'unsafe-eval'`, no legacy `require("url")`).
- Brand hygiene across source files.
- `url-compat` & `error-ring` unit tests (cap `50`, secret redaction).
- `node --throw-deprecation` clean execution (`0` `[DEP0005]` / `[DEP0169]`).
- Synthetic MPEG-TS `ts-indexer` test, live `proxy.js` SSRF blocking (`6/6` vectors → `403`), and `local-bus` `Origin` allowlist (`403` / `200`).

---

## Multi-Platform Packaging

Generate release packages for all three platforms (Samsung Smart TV, LG Smart TV, and Android TV / Google TV / Fire TV / mobile & tablet) from the same codebase:

```bash
# WGT package (Samsung Tizen — zero external SDK required)
python3 scripts/build_wgt.py --out Jixen-unsigned.wgt --update-manifests

# IPK package (LG — zero external SDK required)
python3 scripts/build_ipk.py --out Jixen.ipk --update-manifests

# Universal APK (Android TV & Mobile — native Kotlin Clean Architecture + Media3 ExoPlayer, ~4–6 MB)
python3 scripts/build_apk.py --out Jixen.apk --update-manifests
```

Runtime adapters (`js/boot.js`, `js/platform-bridge.js`, `js/native-player.js`, and `service/local-bus.js`) automatically detect the host runtime (native TV service bus, native Kotlin RPC bus + Media3 ExoPlayer on Android, or hardened local HTTP RPC bus on `127.0.0.1:18560`). Mutable service files respect `JIXEN_DATA_DIR`. Samsung (`.wgt`) and LG (`.ipk`) continue using `service/` (Node.js + `jixen_core.wasm`) unchanged, while Android runs its lightweight native Kotlin backend with zero `libnode.so`/NDK overhead. Development files (`scripts/`, `rust/`, `android/`, `.github/`, documentation, and root manifests) are automatically excluded from TV archives. See [android/README.md](android/README.md) for Android build requirements and optional release signing.

---

## Auto-Sync Pipeline

1. **Scheduled Workflow (`.github/workflows/auto-sync.yml`):** Updates seeds, protocol parameters, the full offline catalog snapshot (`data/portal.json`, all 7 content roots), `jixen_core.wasm`, and publishes `Jixen-unsigned.wgt`, `Jixen.ipk`, and `Jixen.apk` to Releases every 6 hours.
2. **Hot Remote Config (`service/remote-config.js`):** Pulls updated endpoint parameters on launch and every 6 hours without requiring app reinstallation.
3. **Silent App Refresh (`js/platform-bridge.js`):** Refreshes configuration and catalog data automatically in the background while idle.

---

<p align="center">
  <sub><strong>jixen</strong> • Media Player • Built by <strong>JeedX</strong> • v1.0.0</sub>
</p>

### Mouse, trackpad y tablet

- **Mouse/trackpad:** al mover el puntero sobre una tarjeta se enfoca (sin hacer scroll); clic activa; rueda/trackpad desplaza listas horizontales y verticales.
- **Táctil:** un toque enfoca y activa; arrastrar desplaza el riel/lista en el eje del gesto (horizontal en carruseles, vertical en listas). Si hubo arrastre, el clic sintético se suprime para no abrir una tarjeta por accidente. Los campos de texto conservan el comportamiento nativo.
- El modo se detecta con `pointerdown`/`pointerType` y `matchMedia`; añade `html.is-touch-input` / `html.is-mouse-input` para los estilos.
