<div align="center">

<img src="website/public/icon.svg" width="84" height="84" alt="Lunaria Logo" />

# LUNARIA

**Offline Hi-Res music player for Android & Windows * built for people who own their music.**

[**Website (`lunarias.vercel.app`)**](https://lunarias.vercel.app) · [**Download Releases**](https://github.com/Dawnistrator/Lunaria/releases) · [**Windows Blueprint**](docs/WINDOWS_BLUEPRINT.md)

[![Website](https://img.shields.io/badge/Website-lunarias.vercel.app-32428A?style=flat-square)](https://lunarias.vercel.app)
[![Release](https://img.shields.io/github/v/release/Dawnistrator/Lunaria?style=flat-square&label=Release&color=32428A)](https://github.com/Dawnistrator/Lunaria/releases)
[![Android](https://img.shields.io/badge/Android-6.0%2B%20(API%2023%E2%80%9336)-3DDC84?style=flat-square&logo=android&logoColor=white)](https://developer.android.com)
[![Windows](https://img.shields.io/badge/Windows-10%2F11%20x64-0078D6?style=flat-square&logo=windows&logoColor=white)](desktop/README.md)
[![Rust](https://img.shields.io/badge/Rust-2024%20%C2%B7%20Slint%201.19-DEA584?style=flat-square&logo=rust&logoColor=white)](desktop/Cargo.toml)
[![Kotlin](https://img.shields.io/badge/Kotlin-2.4.21%20%C2%B7%20Compose%20M3%201.5-7F52FF?style=flat-square&logo=kotlin&logoColor=white)](https://kotlinlang.org)
[![Privacy](https://img.shields.io/badge/Privacy-No%20Accounts%20%C2%B7%20No%20Telemetry-141827?style=flat-square)](#5-privacy)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue?style=flat-square)](LICENSE)

No accounts, no cloud sync, and no telemetry. Just your FLAC, WAV, ALAC, and MP3 files, a transparent floating-point audio engine, and tactile **Lunar Indigo** interfaces that stay out of your way.

</div>

---

## Screenshots

<div align="center">
<table>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/home.png" width="190" alt="Lunaria Home and Floating Mini-Player" /><br />
      <sub><b>Home &amp; Mini-Player</b></sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/now-playing.png" width="190" alt="Lunaria Now Playing Screen" /><br />
      <sub><b>Now Playing &amp; Seekbar</b></sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/library.png" width="190" alt="Lunaria Library Artists" /><br />
      <sub><b>Library &amp; Artists</b></sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/equalizer.png" width="190" alt="Lunaria 10-Band Equalizer and DSP" /><br />
      <sub><b>Equalizer &amp; 32-bit DSP</b></sub>
    </td>
  </tr>
</table>
</div>

---

## Download

Grab signed installers and packages from [**GitHub Releases**](https://github.com/Dawnistrator/Lunaria/releases) or the [**Lunaria Download Center**](https://lunarias.vercel.app/#download), and verify every download against the attached `SHA256SUMS.txt`.

### Windows 10 / 11 (`x86_64`)

Both Windows editions share Lunaria's core audio crates (`WASAPI` Shared/Exclusive, 64-bit `f64` RBJ biquad DSP, `lofty` atomic tag editing, SQLite `FTS5`), install into separate `%LOCALAPPDATA%` folders without UAC elevation, and share `%APPDATA%\Lunaria\lunaria.db`.

| Edition | UI Stack & Highlights | Best For | Install Folder |
| :--- | :--- | :--- | :--- |
| <img src="website/public/icon.svg" width="24" height="24" align="absmiddle" alt="Lunar Indigo icon" /> **Lunaria** | Rust + Slint `1.19.1`, Material 3, SMTC & `ITaskbarList3`, optional 0-VRAM software renderer | Single lightweight native binary | `%LOCALAPPDATA%\Programs\Lunaria` |
| <img src="website/public/icon-eclipse.svg" width="24" height="24" align="absmiddle" alt="Pure Black icon" /> **Lunaria Eclipse** | Tauri v2 + React 19 + Tailwind CSS v4, dark obsidian glass, ephemeral WebView2 tray teardown, Enhanced LRC word sync | Modern dark glass desktop shell with tray hibernation | `%LOCALAPPDATA%\Programs\Lunaria Eclipse` |

| File | Edition & Format |
| :--- | :--- |
| `Lunaria-v*-windows-x64-setup.exe` | **Lunaria** per-user NSIS installer |
| `Lunaria-v*-windows-x64-portable.zip` | **Lunaria** zero-install portable ZIP (`lunaria.exe` + `portable.flag`, stores data in `./data/`) |
| `Lunaria-Eclipse-v*-windows-x64-setup.exe` | **Lunaria Eclipse** per-user NSIS installer |
| `Lunaria-Eclipse-v*-windows-x64-portable.zip` | **Lunaria Eclipse** zero-install portable ZIP (`lunaria-eclipse.exe` + `portable.flag`, stores data in `./data/`) |

### Android — Choose Your Edition

All three Android editions share Lunaria's offline 32-bit float audio engine, declare zero network permissions (`INTERNET` / `ACCESS_NETWORK_STATE`), and use distinct package IDs so they can be installed side by side.

| Edition | Min Android | UI & Highlights | Best For | Package ID |
| :--- | :--- | :--- | :--- | :--- |
| <img src="website/public/icon.svg" width="24" height="24" align="absmiddle" alt="Lunar Indigo icon" /> **Lunaria** (Lunar Indigo) | Android 8.0+ (API 26) | Material 3 Expressive, Glance home widget, Android Auto, In-File Tag Editor, Virtual CUE | Modern phones wanting the complete feature set | `com.lunaria.music` |
| <img src="website/public/icon-eclipse.svg" width="24" height="24" align="absmiddle" alt="Pure Black icon" /> **Lunaria Eclipse** (Pure Black) | Android 7.0+ (API 24) | Bespoke Dark Glass (pure Compose Foundation, zero Material 3), gesture player, 10-band Bode DSP, per-device TWS/LDAC Auto-EQ | Audiophiles wanting a dark glass UI without Material 3 | `com.lunaria.music.eclipse` |
| <img src="website/public/icon-classic.svg" width="24" height="24" align="absmiddle" alt="Moonlight Silver icon" /> **Lunaria Classic** (Moonlight Silver) | Android 6.0+ (API 23) | Minimalist native XML Views (`RecyclerView`), fast folder & track browsing, low-RAM `RGB_565` artwork cache | Legacy Android 6/7 devices, dedicated DAPs, low-RAM phones | `com.lunaria.music.legacy` |

#### Release APK Files

| File | Edition & Recommended Device |
| :--- | :--- |
| `Lunaria-v*-arm64-v8a.apk` | **Lunaria** for modern 64-bit ARM phones (Android 8.0+, smallest APK) |
| `Lunaria-v*-universal.apk` | **Lunaria** universal package if you are unsure of your CPU architecture |
| `Lunaria-Eclipse-v*-arm64-v8a.apk` | **Lunaria Eclipse** for modern 64-bit ARM phones (Android 7.0+, recommended) |
| `Lunaria-Eclipse-v*-universal.apk` | **Lunaria Eclipse** universal package if you are unsure of your CPU architecture |
| `Lunaria-Classic-v*-armeabi-v7a.apk` | **Lunaria Classic** for 32-bit ARM phones and classic DAPs (Android 6.0+, recommended for legacy devices) |
| `Lunaria-Classic-v*-arm64-v8a.apk` | **Lunaria Classic** for 64-bit ARM phones wanting minimalist XML Views & minimal RAM usage |
| `Lunaria-Classic-v*-universal.apk` | **Lunaria Classic** universal package for any Android 6.0+ device |

---

## What Makes Lunaria Different

### 1. Honest Hi-Res Audio Pipeline
Instead of slapping "Hi-Res" badges on mystery audio routing, both Android and Windows expose the real stage-by-stage path inside **Audio Signal Path**:

```mermaid
flowchart LR
    File["Local Audio — FLAC · WAV · ALAC · MP3 · OGG · AIFF"] --> Dec["Decoder — MediaCodec / NextLib FFmpeg (Android) · Symphonia (Windows)"]
    Dec -->|DSP Mode| DSP["32-bit Float / f64 RBJ Biquad EQ · AutoEQ · ReplayGain · Speed · Crossfade"]
    Dec -->|Purist Direct| Direct["Android 13+ Direct PCM / USB DAC · Windows WASAPI Exclusive Bit-Perfect"]
    DSP --> Out["Speaker · Wired · Bluetooth · USB DAC"]
    Direct --> Out
```

- **Float DSP Pipeline:** End-to-end 32-bit float (`LunariaAudioProcessorChain` on Android) and 64-bit internal / 32-bit float I/O (`lunaria-dsp` on Windows) featuring real-time 10-band RBJ biquad EQ + live Bode curve, parametric AutoEQ `.txt` import, ReplayGain/R128 headroom, L/R balance, mono downmix, soft limiter, pitch-preserving playback speed (`0.5x`–`2.0x`), and equal-power cosine crossfade.
- **Bluetooth TWS / LDAC Optimization:** Enables true 32-bit float `AudioTrack` (`PCM_FLOAT`) output in DSP mode to preserve 24-bit LDAC headroom through AudioFlinger, paired with automatic per-device Bluetooth/output **Auto-EQ** profile switching (`LunariaPlaybackService`).
- **Bit-Perfect Hardware Output:** Supports Direct PCM / USB DAC exclusive routing on Android 13+/14+ and **WASAPI Exclusive** on Windows (`24-in-32` container negotiation) with automatic pause on DAC disconnect.
- **Format Coverage:** Platform codecs + bundled **NextLib FFmpeg (`1.11.1-0.19.0`)** on Android (down to Android 6.0 via Lunaria Classic) and pure-Rust **Symphonia** on Windows for FLAC, WAV, ALAC, AAC, MP3, OGG Vorbis, AIFF, APE, WavPack, and WMA.

### 2. Tactile Craft & Lunar Indigo Identity
- **Concept B Monogram & Lunar Indigo (`#32428A`):** Unified visual identity across Android, Windows Desktop, and Web (`#0D101B` night / `#F5F7FC` light baselines — documented in [`website/DESIGN.md`](website/DESIGN.md)).
- **Dynamic Artwork Theme (HCT):** Mathematically aligned Material 3 color extraction from the active album cover on both Android (`AlbumArtColorScheme`) and Windows (`mcu-material-color` via `LunariaTheme`).
- **Studio Controls & Typography:** Bundled offline **JetBrains Mono** everywhere, smooth marquee track titles, wavy seekbars, live 20 Hz–20 kHz EQ frequency plot, and an optional **Zero-VRAM Software Renderer** on Windows.

### 3. Built for Real Local Libraries
- **Safe In-File Tag & Cover Editor:** Streaming Kotlin writer (`FLAC`, `MP3`, `MP4/M4A` via Android 11+ `MediaStore.createWriteRequest`) and `lofty` atomic writer on Windows with **File-Lock Handover** so currently playing tracks can be edited cleanly without Windows file-lock errors.
- **Instant Offline Search & Cue Splitting:** SQLite `FTS5` instant search, virtual `.cue` track splitting, synced `.lrc` / embedded lyrics with tap-to-seek, drag-to-reorder persistent queues, M3U/M3U8 import/export, folder whitelist/blacklist filters, local Smart Playlists, and Listening Stats.
- **Android Form Factors:** Adaptive layouts for phones, foldables, and tablets, plus a Glance home screen widget (`lunaria_widget_info.xml`) and Android Auto (`MediaLibraryService`).

### 4. Native Windows Shell & Automatic Discord Rich Presence
- **Full OS Integration (`lunaria-win`):** Windows SMTC Media Flyout & Lock Screen artwork/controls, System Tray (`Close to Tray` with `0 Hz` UI idle redraw), Taskbar `ITaskbarList3` preview buttons & progress bar, Explorer `WM_DROPFILES` drag-and-drop, and Single-Instance Named Pipe forwarding.
- **Automatic Discord Rich Presence:** Enabled by default with a one-click **Discord RPC: On / Off** toggle in Settings. Talks to the Discord app through local Windows Named Pipes (`\\.\pipe\discord-ipc-0..9`) to show active Track Title, Artist, and `Codec • Bitrate • Sample Rate` with `PLAY`/`PAUSE` sync. Lunaria Eclipse can also show the [album cover](desktop-eclipse/README.md#discord-rich-presence) (an online lookup, off by default), a custom image or GIF URL, or its animated vinyl.
- **Stream Overlay (Lunaria Eclipse):** Shows the playing song in OBS and other streaming apps on the same PC, as a card, a spinning vinyl, a slim bar, or synced lyrics. Off by default. See the [setup steps](desktop-eclipse/README.md#stream-overlay).

### 5. Privacy
Lunaria has no accounts, analytics, or telemetry, and your library stays on your device.

- **Android (all three editions):** No internet permission, so the apps cannot go online.
- **Lunaria for Windows:** No HTTP or TLS libraries.
- **Lunaria Eclipse for Windows:** Goes online only if you turn on **Find album covers online** in Settings. It then sends the artist and album names of the playing song to MusicBrainz and checks Cover Art Archive for a cover. Audio, embedded artwork, and file paths are not sent. The optional stream overlay serves the playing song, its lyrics, and the next song on `127.0.0.1`, which only apps on the same PC can open.

The Discord app loads the activity image from the internet itself. You can check the Android permissions and Windows dependencies:

```bash
# Android: verify zero INTERNET / ACCESS_NETWORK_STATE permissions in any compiled APK
aapt2 dump permissions app/build/outputs/apk/release/app-arm64-v8a-release.apk
aapt2 dump permissions app-modern/build/outputs/apk/release/app-modern-arm64-v8a-release.apk
aapt2 dump permissions app-legacy/build/outputs/apk/release/app-legacy-armeabi-v7a-release.apk
```

```powershell
# Windows Standard (desktop/): zero HTTP / TLS / socket / tokio crates (0 matches)
Push-Location desktop
cargo tree --workspace --edges normal | Select-String -Pattern "reqwest|hyper|tokio|curl|ureq|surf|isahc|rustls|native-tls|openssl|h2|quinn|tungstenite"
Pop-Location

# Windows Eclipse (desktop-eclipse/src-tauri/): no bundled HTTP/TLS crates (0 matches); the optional cover lookup uses WinHTTP from Windows
Push-Location desktop-eclipse/src-tauri
cargo tree --edges normal | Select-String -Pattern "reqwest|hyper|curl|ureq|surf|isahc|rustls|native-tls|openssl|h2|quinn|tungstenite"
cargo tree -i tokio -e features | Select-String -Pattern 'tokio feature "net"'
Pop-Location
```

---

## Repository & Architecture

| Directory | Scope | Details |
| :--- | :--- | :--- |
| [`app/`](app), [`app-modern/`](app-modern), [`app-legacy/`](app-legacy), [`core/`](core), [`feature/`](feature) | **Android Apps** (`com.lunaria.music*`) | 14-module workspace serving **Lunaria** (`:app`), **Lunaria Eclipse** (`:app-modern`), and **Lunaria Classic** (`:app-legacy`) |
| [`desktop/`](desktop/README.md) | **Windows Standard** (`lunaria-desktop`) | Pure Rust (`edition = "2024"`) + Slint `1.19.1` + WASAPI 8-crate workspace |
| [`desktop-eclipse/`](desktop-eclipse/README.md) | **Windows Eclipse** (`lunaria-eclipse`) | Tauri v2 + React 19 + Tailwind CSS v4 shell reusing `desktop/crates/` |
| [`website/`](website/package.json) | **Web Overview** (`lunarias.vercel.app`) | Bilingual (`EN`/`ID`) Next.js `16.4` + React `19` + Tailwind `4` landing page |
| [`docs/`](docs/WINDOWS_BLUEPRINT.md) | **Docs & Brand** | Desktop architecture blueprint, screenshots, and Discord PNG assets |

<details>
<summary>Android 14-Module & Desktop Workspace Breakdown</summary>

| Android Module | Responsibility |
| :--- | :--- |
| `:app` | **Lunaria** (`com.lunaria.music`, `minSdk = 26`): Adaptive Material 3 Expressive shell, Glance widget, Android Auto entry |
| `:app-modern` | **Lunaria Eclipse** (`com.lunaria.music.eclipse`, `minSdk = 24`): Bespoke Dark Glass player on pure Compose Foundation (zero Material 3) + TWS/LDAC Auto-EQ UI |
| `:app-legacy` | **Lunaria Classic** (`com.lunaria.music.legacy`, `minSdk = 23`): Ultra-lightweight XML Views (`RecyclerView` + `ViewBinding`) + `RGB_565` low-RAM artwork loader |
| `:core:model` | Pure Kotlin domain models, ReplayGain math, AutoEQ/LRC/M3U/CUE parsers, Smart Playlist rules, `DeviceEqProfile` |
| `:core:designsystem` | Bundled JetBrains Mono typography, `MaterialExpressiveTheme`, HCT color extraction, icons (used by `:app`) |
| `:core:database` | Room database (`lunaria.db`, `v3`), DAOs, DataStore (`lunaria_prefs`), persisted queue & per-device Auto-EQ profiles (`minSdk = 23`) |
| `:core:media-scanner` | MediaStore scanner/observer, header & ReplayGain parser, in-file tag writer, lyrics loader (`minSdk = 23`) |
| `:core:audio-engine` | `LunariaPlaybackService`, `LunariaAudioProcessorChain`, `LunariaDspAudioProcessor`, 32-bit float AudioTrack/LDAC output, per-device Auto-EQ switching (`minSdk = 23`) |
| `:feature:*` | `home`, `library`, `player`, `search`, `equalizer`, `settings` UI screens & view models (used by `:app`) |

| Desktop Crate (`desktop/`) | Responsibility |
| :--- | :--- |
| `lunaria-model` | Pure domain models, parsers (AutoEQ, CUE, LRC, M3U), ReplayGain, Smart Playlists (`zero I/O`) |
| `lunaria-dsp` | Lock-free `f64` RBJ biquad 10-band EQ, AutoEQ, balance, mono, limiter, cosine crossfade |
| `lunaria-audio` | `symphonia` decoders, `rtrb` ring buffer, `rubato` resampler, WSOLA speed, WASAPI Shared & Exclusive |
| `lunaria-scanner` | Parallel `rayon` indexer, `notify` watcher, `blake3` artwork cache, HCT seed extraction |
| `lunaria-tags` | `lofty` tag/cover writer with Windows File-Lock Handover Protocol |
| `lunaria-db` | Bundled SQLite WAL + FTS5 instant search, queue persistence, Portable Mode |
| `lunaria-win` | Pure Win32/WinRT SMTC, System Tray, `ITaskbarList3`, Single-Instance Pipe, `WM_DROPFILES`, Discord IPC |
| `lunaria-desktop` | Slint `1.19.1` UI shell (`#32428A` Lunar Indigo), controller, Bode plot & tray lifecycle |

</details>

---

## Tech Stack

- **Android:** `minSdk = 26` (`:app`), `24` (`:app-modern`), `23` (`:app-legacy` & shared `:core:*`), `compileSdk = 37`, `targetSdk = 36` · AGP `9.1.1` · Gradle `9.3.1` · Kotlin `2.4.21` · Jetpack Compose (`BOM 2026.11.01`, Material 3 `1.5.0`, Adaptive `1.2.0`) · Media3 `1.11.1` · NextLib FFmpeg `1.11.1-0.19.0` · Room `2.8.5` · Hilt `2.60.1` · Coil `3.4.0` · Glance `1.2.0` · DataStore `1.2.1`
- **Windows Desktop:** Rust (`edition = "2024"`, MSRV `1.99`) · Slint `1.19.1` (`FemtoVG` + `Software` fallback) · Tauri `2` + React `19` + Tailwind CSS `4` (Eclipse) · `wasapi` + `windows` Win32/WinRT · `symphonia` · `rubato` · `rusqlite` (`bundled`) · `lofty` · `mcu-material-color` · NSIS installers
- **Website:** Next.js `16.4` · React `19` · TypeScript `5.8` · Tailwind CSS `4` · `@phosphor-icons/react`

---

## Building, Testing & Releases

### Android
```bash
# Debug build & unit tests
./gradlew assembleDebug testDebugUnitTest :core:model:test

# Signed split + universal release APKs for all three Android editions (requires keystore.properties or LUNARIA_KEYSTORE_* env vars)
./gradlew :app:assembleRelease :app-modern:assembleRelease :app-legacy:assembleRelease

# Signed Play Store App Bundle (Lunaria)
./gradlew :app:bundleRelease
```

Copy [`keystore.properties.example`](keystore.properties.example) to `keystore.properties` (gitignored) for local release signing, or configure `LUNARIA_KEYSTORE_BASE64`, `LUNARIA_KEYSTORE_PASSWORD`, `LUNARIA_KEY_ALIAS`, and `LUNARIA_KEY_PASSWORD` for automated GitHub Actions builds via [`.github/workflows/release.yml`](.github/workflows/release.yml) (`v*` tags).

### Windows Desktop

Run **Lunaria Standard** from [`desktop/`](desktop/README.md):
```powershell
$env:CARGO_BUILD_WARNINGS = "deny"
cargo fmt --all --check
cargo clippy --workspace --all-targets
cargo test --workspace
cargo bench -p lunaria-dsp -- --test
cargo build --release -p lunaria-desktop
```

Run **Lunaria Eclipse** from [`desktop-eclipse/`](desktop-eclipse/README.md):
```powershell
Push-Location desktop-eclipse
npm ci
npm run build
Push-Location src-tauri
$env:CARGO_BUILD_WARNINGS = "deny"
cargo fmt --check
cargo clippy --all-targets
cargo test
cargo build --release
Pop-Location
Pop-Location
```

Tagging a commit with `win-*` (for example `win-v1.1.0`) triggers [`.github/workflows/release-windows.yml`](.github/workflows/release-windows.yml) to build and publish installers ([`lunaria-installer.nsi`](desktop/packaging/windows/lunaria-installer.nsi) and [`lunaria-eclipse-installer.nsi`](desktop-eclipse/packaging/windows/lunaria-eclipse-installer.nsi)), portable ZIPs, and `SHA256SUMS.txt` for both Windows editions. Eclipse-only updates use separate `eclipse-win-v*` tags and are published manually.

### Website
Run from `website/`:
```bash
npm run lint
npm run build
```

---

## License

Lunaria (Android, Windows Desktop, Website, and workspace crates) is licensed under the **GNU General Public License v3.0 (`GPL-3.0-only`)** — see [`LICENSE`](LICENSE) for full terms.
