# Lunaria Eclipse for Windows (`desktop-eclipse/`)

Offline dark obsidian Windows desktop player built with **Tauri v2**, **React 19**, **Tailwind CSS v4**, **Framer Motion**, and **shadcn/ui**. The opaque window uses a fixed dark palette. The Tauri backend reuses shared crates in `../desktop/crates/` and destroys the WebView2 window whenever you close it to the Windows System Tray.

## Ephemeral WebView2 Lifecycle

Closing the window (`X`, `WM_CLOSE`, or the **Tray** button) keeps the Rust audio host alive while unloading the browser process tree:

1. `CloseRequested` cancels default app exit and dispatches `WebviewWindow::destroy()`, releasing `ICoreWebView2Controller` and closing the `msedgewebview2.exe` processes (`LunariaEclipseTauri\WebView2Data`).
2. `WindowEvent::Destroyed` triggers `SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX)` to trim host memory, and a 2.5-second watchdog terminates any lingering `msedgewebview2.exe` matching the captured browser PID.
3. The Rust host remains in the System Tray, running WASAPI playback, 64-bit DSP, queue progression, `DiscordRpcHost`, and the `LunariaEclipseTauriV1` single-instance listener.
4. Clicking the tray icon (or launching `lunaria-eclipse.exe` again) respawns the `"main"` `WebviewWindow` and rehydrates library, playback, artwork, and EQ state over Tauri IPC.

## Architecture

| Layer | File(s) | Responsibility |
| :--- | :--- | :--- |
| **Tauri Host & Tray Lifecycle** | [`src-tauri/src/main.rs`](src-tauri/src/main.rs) | Single instance (`LunariaEclipseTauriV1`), `lunaria-art` protocol handler, `eclipse-tray` icon and context menu, isolated WebView2 `data_directory`, `CloseRequested -> destroy()`, 2.5s `msedgewebview2.exe` watchdog, background telemetry loop |
| **Audio, Library & IPC Backend** | [`src-tauri/src/backend.rs`](src-tauri/src/backend.rs) | Wraps `PlaybackEngine`, `DspConfigStore`, `BiquadDspEngine` Bode curve evaluation, `LibraryDb`, `scan_library`, `save_track_tags` (File-Lock Handover), AutoEQ `.txt` import, per-device EQ profiles, folder exclusion rules, artwork cache maintenance, Win32 startup registration (`HKCU\...\Run`), `DiscordRpcHost`, and 42 Tauri commands |
| **Windows Window & Palette** | [`src-tauri/src/backdrop.rs`](src-tauri/src/backdrop.rs) | Keeps the native window opaque, applies DWM dark mode and rounded corners, and extracts the cover-derived HCT palette |
| **Build Script & Loader Copy** | [`src-tauri/build.rs`](src-tauri/build.rs) | Runs `tauri_build::build()` and copies `src-tauri/vendor/WebView2Loader.dll` beside GNU builds (MSVC links `WebView2LoaderStatic.lib` statically) |
| **React + Tailwind + Framer UI** | [`src/App.tsx`](src/App.tsx), [`src/components/`](src/components/), [`src/lib/tauri.ts`](src/lib/tauri.ts) | Frameless opaque titlebar, animated sidebar (`layoutId`), Library (Songs/Albums/Artists/Smart Lists), Folders, 10-band Canvas Bode Equalizer + Per-Device Auto-EQ, Queue, structured Settings (Playback, Appearance, Tray/Startup, Excluded Folders, Discord RPC, Cache, Shortcuts), Floating Playback Dock, fullscreen Now Playing overlay (Enhanced LRC word-sync Lyrics, Signal Path, Lofty Tag Editor), auto-dismissing status alerts |

Eclipse follows the [default ytm-rs preset](https://github.com/grapedjuice/ytm-rs/blob/ef1e1a19f440b1f91cb6817c4957fce3d89ee417/assets/themes/presets/ytm-rs.json) for its dark palette, cover-derived accent, glass sidebar, floating playback bar, and fullscreen lyrics. Eclipse renders its own interface from the local library and uses bundled Inter under the [SIL Open Font License](public/fonts/LICENSE-inter.txt).

## Build & Development Commands

Run frontend build first so `custom-protocol` embeds `dist/` into `lunaria-eclipse.exe`:

```powershell
# 1. Install frontend dependencies & bundle React/Tailwind assets into dist/
Push-Location desktop-eclipse
npm install
npm run build
Pop-Location

# 2. Build Release binary (embeds dist/ via default custom-protocol feature and copies WebView2Loader.dll)
Push-Location desktop-eclipse/src-tauri
cargo build --release
Pop-Location
```

For Vite HMR frontend development alongside Rust:

```powershell
# Terminal 1
Push-Location desktop-eclipse; npm run dev; Pop-Location

# Terminal 2 (disables custom-protocol so WebView2 connects to http://localhost:1420)
Push-Location desktop-eclipse/src-tauri; cargo run --no-default-features; Pop-Location
```

## Storage & Portable Mode

- **Standard Mode:** Shares `%APPDATA%\Lunaria\lunaria.db` and `%LOCALAPPDATA%\Lunaria\artwork-cache\` with the Slint desktop app via `lunaria_db::resolve_storage_paths`, adds `eclipse_ui.json` for glass/device-EQ preferences, and isolates WebView2 browser state under `%LOCALAPPDATA%\LunariaEclipseTauri\WebView2Data`.
- **Portable Mode:** Place an empty `portable.flag` file beside `lunaria-eclipse.exe` to store `lunaria.db`, `eclipse_ui.json`, artwork cache, logs, and `webview2/` inside `./data/`.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause |
| `Left` / `Right` | Seek `-5s` / `+5s` |
| `Ctrl+K` | Focus library search |
| `Ctrl+O` | Open audio files dialog |
| `Ctrl+E` | Jump to Equalizer & DSP |
| `M` | Mute / Unmute |
| `Esc` | Close fullscreen Now Playing overlay |

## Packaging & Releases

- **NSIS Per-User Installer:** [`packaging/windows/lunaria-eclipse-installer.nsi`](packaging/windows/lunaria-eclipse-installer.nsi) installs into `%LOCALAPPDATA%\Programs\Lunaria Eclipse` without UAC elevation, creates Start Menu/Desktop shortcuts, registers `HKCU` `OpenWithProgids` associations for `LunariaEclipse.AudioFile`, and cleans up shortcuts, associations, and `HKCU\...\Run\LunariaEclipse` on uninstall.
- **GitHub Actions CI:** [`../.github/workflows/release-windows.yml`](../.github/workflows/release-windows.yml) builds both **Lunaria Standard** and **Lunaria Eclipse** for `x86_64-pc-windows-msvc` on `win-*` tags, verifies zero HTTP/TLS dependencies (`cargo tree`), runs Clippy (`CARGO_BUILD_WARNINGS=deny`) and tests, and publishes installers, portable ZIPs (`portable.flag`), and `SHA256SUMS.txt`.
