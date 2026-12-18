# Lunaria Eclipse for Windows (`desktop-eclipse/`)

Dark obsidian Windows desktop player for local music, built with **Tauri v2**, **React 19**, **Tailwind CSS v4**, **Framer Motion**, and **shadcn/ui**. The opaque window uses a fixed dark palette. The Tauri backend reuses shared crates in `../desktop/crates/` and destroys the WebView2 window whenever you close it to the Windows System Tray.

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
| **Audio, Library & IPC Backend** | [`src-tauri/src/backend.rs`](src-tauri/src/backend.rs) | Wraps `PlaybackEngine`, `DspConfigStore`, `BiquadDspEngine` Bode curve evaluation, `LibraryDb`, `scan_library`, `save_track_tags` (File-Lock Handover), AutoEQ `.txt` import, per-device EQ profiles, folder exclusion rules, artwork cache maintenance, Win32 startup registration (`HKCU\...\Run`), `DiscordRpcHost`, and 43 Tauri commands |
| **Stream Overlay** | [`src-tauri/src/stream_overlay.rs`](src-tauri/src/stream_overlay.rs), [`src-tauri/src/overlay/`](src-tauri/src/overlay/) | Opt-in HTTP server on `127.0.0.1:38400` built on `std::net`, plus the HTML, CSS, and JS for the three now-playing designs |
| **Windows Window & Palette** | [`src-tauri/src/backdrop.rs`](src-tauri/src/backdrop.rs) | Keeps the native window opaque, applies DWM dark mode and rounded corners, and extracts the cover-derived HCT palette |
| **Build Script & Loader Copy** | [`src-tauri/build.rs`](src-tauri/build.rs) | Runs `tauri_build::build()` and copies `src-tauri/vendor/WebView2Loader.dll` beside GNU builds (MSVC links `WebView2LoaderStatic.lib` statically) |
| **React + Tailwind + Framer UI** | [`src/App.tsx`](src/App.tsx), [`src/components/`](src/components/), [`src/lib/tauri.ts`](src/lib/tauri.ts) | Frameless opaque titlebar, animated sidebar (`layoutId`), Library (Songs/Albums/Artists/Smart Lists), Folders, 10-band Canvas Bode Equalizer + Per-Device Auto-EQ, Queue, structured Settings (Playback, Appearance, Tray/Startup, Excluded Folders, Discord RPC, Cache, Shortcuts), Floating Playback Dock, fullscreen Now Playing overlay (Enhanced LRC word-sync Lyrics, Signal Path, Lofty Tag Editor), auto-dismissing status alerts |

Eclipse follows the [default ytm-rs preset](https://github.com/grapedjuice/ytm-rs/blob/ef1e1a19f440b1f91cb6817c4957fce3d89ee417/assets/themes/presets/ytm-rs.json) for its dark palette, cover-derived accent, glass sidebar, floating playback bar, and fullscreen lyrics. Eclipse renders its own interface from the local library and uses bundled Inter under the [SIL Open Font License](public/fonts/LICENSE-inter.txt).

## Library, Volume & Loudness

- **Sortable song lists:** Click the **Title**, **Album**, **Format**, or **Time** header to sort. Click the same header again to reverse the order.
- **Volume and EQ readouts:** The playback dock shows volume as a percentage, and each equalizer band shows its gain in dB.
- **Volume is remembered:** Eclipse opens at the volume you last set. If you close it while muted, it opens muted, and unmuting returns to that volume.
- **Loudness normalization:** Uses the ReplayGain or R128 tags already in your files; Lunaria does not analyze audio. If a tagged track has no peak data, its combined tag and preamp gain is capped at 0 dB. Untagged tracks get only the manual preamp. Purist Bit-Perfect bypasses all DSP, including this setting.

## Discord Rich Presence

Discord shows the first image available:

1. The album cover, if **Find album covers online** is on and a cover is found.
2. Your own image or GIF from **Discord Large Image URL**.
3. The animated Lunaria Eclipse vinyl.

### Album covers

**Find album covers online** is off by default. When it is on, Lunaria looks up the playing album while Discord is connected:

- It sends the artist and album names to [MusicBrainz](https://musicbrainz.org), then asks [Cover Art Archive](https://coverartarchive.org) whether the matching album has a front cover. Both services can see your IP address, as with any web request.
- It gives Discord the Cover Art Archive link, and Discord loads the image.
- It does not upload audio, embedded artwork, or file paths.

Songs need artist and album tags. Albums missing from MusicBrainz, or without a cover there, use your own image or the vinyl. You can add missing covers through the MusicBrainz website. Found covers are remembered until you close Lunaria Eclipse.

### Custom image or GIF

The URL must meet these rules:

- It uses `https://` and a public hostname. Local hosts, IP addresses, and URLs with sign-in credentials are rejected.
- Its path ends in `.gif`, `.png`, `.jpg`, `.jpeg`, or `.webp`.
- It points to the image file. Share pages from GitHub, Google Drive, Dropbox, Imgur, Giphy, and Tenor are rejected; direct media hosts such as `i.imgur.com`, `media.giphy.com`, and `media1.tenor.com` work.

Lunaria passes the URL to the local Discord client over a named pipe and never opens it. Discord loads the image itself. Discord attachment links expire, so a stable public image URL is more reliable.

You can also save a custom Discord Application ID (digits only, up to 20).

## Stream Overlay

The stream overlay shows the playing song in OBS or any streaming app that has a browser source. It shows the cover, title, artist, and progress, and it keeps working while Lunaria Eclipse is in the tray.

1. Open **Settings > Stream overlay** and turn it on.
2. Choose a design and select **Copy URL**.
3. In OBS, add a **Browser** source, paste the URL, and enter the size from the table.

| Design | URL | Size |
| :--- | :--- | :--- |
| **Card** | `http://127.0.0.1:38400/card` | 600 × 176 |
| **Vinyl** | `http://127.0.0.1:38400/vinyl` | 360 × 456 |
| **Bar** | `http://127.0.0.1:38400/bar` | 640 × 64 |
| **Lyrics** | `http://127.0.0.1:38400/lyrics` | 800 × 200 |

The design scales with the source, so a larger width and height in the same proportions gives a larger, still sharp overlay. The background is transparent.

- **Start order:** If OBS was open before Lunaria Eclipse, the source stays empty. Open its properties and select **Refresh cache of current page**. After it has loaded once, it reconnects by itself.
- **Covers** come from your files, so no internet connection or lookup is needed. Songs without a cover show the Lunaria mark.
- **Lyrics** come from an `.lrc` file next to the song or from its tags. The current line is large, with the next one below it. Words light up one by one if the lyrics have a timestamp for each word. The design hides when a song has no lyrics with timestamps.
- **Hide while paused** is on by default.
- **Show only when a new song starts** shows Card, Vinyl, and Bar for 3 to 30 seconds and then hides them. Lyrics stay on screen.
- **Show the next song** replaces the artist with the next song in the queue during the last 15 seconds. It shows nothing when repeat one is on or the queue ends.
- **Appearance:** The panel can follow the dark or light theme, take a tint from each song's album cover, or use a color you pick. On your own color, the text turns dark or light so it stays readable. You can also change the panel opacity or hide the cover and progress. The progress color follows the album cover unless you choose your own. Open sources update by themselves.
- **Same PC only:** The page is served on `127.0.0.1`, so the streaming app must run on the same PC. Other devices cannot open it, and requests from other websites are refused. File paths are never included.
- **Port 38400** must be free. If another app uses it, Settings says so and Lunaria Eclipse tries again every 10 seconds.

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
- **GitHub Actions CI:** [`../.github/workflows/release-windows.yml`](../.github/workflows/release-windows.yml) builds both **Lunaria Standard** and **Lunaria Eclipse** for `x86_64-pc-windows-msvc` on `win-*` tags, checks for bundled HTTP/TLS crates (`cargo tree`), runs Clippy (`CARGO_BUILD_WARNINGS=deny`) and tests, and publishes installers, portable ZIPs (`portable.flag`), and `SHA256SUMS.txt`.
- **Eclipse-only releases:** `eclipse-win-v*` tags (for example `eclipse-win-v1.1.2`) are published manually and do not trigger the workflow. Builds made with the GNU toolchain must ship `WebView2Loader.dll` beside the executable; pass its path to `makensis` with `/DWEBVIEW2_DLL`.
