#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod artwork_lookup;
mod backdrop;
mod backend;
mod stream_overlay;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;

use lunaria_win::{ShellCommand, SingleInstanceOutcome, acquire_or_forward};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, DragDropEvent, Emitter, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Threading::{
    GetCurrentProcess, OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    PROCESS_TERMINATE, QueryFullProcessImageNameW, SetProcessWorkingSetSize, TerminateProcess,
    WaitForSingleObject,
};
use windows::core::PWSTR;

use crate::backend::{EclipseBackend, emit_state_if_open, open_external_paths_and_scan};

fn webview2_data_dir(backend: &EclipseBackend) -> PathBuf {
    let dir = if backend.storage_paths.is_portable {
        backend.storage_paths.data_dir.join("webview2")
    } else {
        std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| backend.storage_paths.data_dir.clone())
            .join("LunariaEclipseTauri")
            .join("WebView2Data")
    };
    let _ = fs::create_dir_all(&dir);
    dir
}

fn percent_decode_path(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3])
            && let Ok(val) = u8::from_str_radix(hex, 16)
        {
            out.push(val);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn trim_host_working_set() {
    unsafe {
        let _ = SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
    }
}

fn spawn_webview_watchdog(pid: u32, backend: Arc<EclipseBackend>) {
    if pid == 0 {
        return;
    }
    std::thread::Builder::new()
        .name("eclipse-wv2-watchdog".to_owned())
        .spawn(move || {
            std::thread::sleep(Duration::from_millis(2_500));
            if backend.webview_pid.load(Ordering::Acquire) == pid {
                return;
            }
            unsafe {
                let Ok(handle) = OpenProcess(
                    PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE,
                    false,
                    pid,
                ) else {
                    return;
                };

                let mut buf = [0u16; 1024];
                let mut len = buf.len() as u32;
                let ok_name = QueryFullProcessImageNameW(
                    handle,
                    PROCESS_NAME_WIN32,
                    PWSTR(buf.as_mut_ptr()),
                    &raw mut len,
                )
                .is_ok();

                if ok_name {
                    let exe_path = String::from_utf16_lossy(&buf[..len as usize]);
                    if exe_path
                        .to_ascii_lowercase()
                        .ends_with("msedgewebview2.exe")
                    {
                        // WAIT_TIMEOUT (258) means still running after 2.5s -> force-terminate orphan.
                        let wait_res = WaitForSingleObject(handle, 0);
                        if wait_res.0 == 258 {
                            let _ = TerminateProcess(handle, 0);
                        }
                    }
                }
                let _ = CloseHandle(handle);
            }
            trim_host_working_set();
        })
        .ok();
}

pub fn spawn_or_focus_main_window(app: &AppHandle, backend: &Arc<EclipseBackend>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }

    let wv2_dir = webview2_data_dir(backend);
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Lunaria Eclipse")
        .inner_size(1240.0, 800.0)
        .min_inner_size(940.0, 620.0)
        .decorations(false)
        .transparent(false)
        .shadow(true)
        .center()
        .data_directory(wv2_dir);

    let Ok(win) = builder.build() else {
        return;
    };

    backdrop::apply_window_backdrop(&win);

    let backend_wv = Arc::clone(backend);
    let _ = win.with_webview(move |wv| unsafe {
        if let Ok(core) = wv.controller().CoreWebView2() {
            let mut pid = 0u32;
            if core.BrowserProcessId(&mut pid).is_ok() && pid != 0 {
                backend_wv.webview_pid.store(pid, Ordering::Release);
            }
        }
    });

    let app_for_win = app.clone();
    let backend_for_win = Arc::clone(backend);
    win.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            if !backend_for_win.quit_requested.load(Ordering::Acquire) {
                api.prevent_close();
                if backend_for_win.minimize_to_tray_enabled() {
                    teardown_main_webview(&app_for_win, &backend_for_win);
                } else {
                    quit_host_cleanly(&app_for_win, &backend_for_win);
                }
            }
        }
        WindowEvent::Destroyed => {
            let pid = backend_for_win.webview_pid.swap(0, Ordering::AcqRel);
            if pid != 0 {
                spawn_webview_watchdog(pid, Arc::clone(&backend_for_win));
            }
            trim_host_working_set();
        }
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) => {
            open_external_paths_and_scan(&backend_for_win, paths, Some(&app_for_win));
        }
        _ => {}
    });
}

pub fn teardown_main_webview(app: &AppHandle, backend: &Arc<EclipseBackend>) {
    backend.persist_queue_now();
    let app_m = app.clone();
    let backend_m = Arc::clone(backend);
    let _ = app.run_on_main_thread(move || {
        let pid = backend_m.webview_pid.swap(0, Ordering::AcqRel);
        if pid != 0 {
            spawn_webview_watchdog(pid, Arc::clone(&backend_m));
        }
        if let Some(win) = app_m.get_webview_window("main") {
            let _ = win.destroy();
        }
        trim_host_working_set();
    });
}

pub fn quit_host_cleanly(app: &AppHandle, backend: &Arc<EclipseBackend>) {
    backend.quit_requested.store(true, Ordering::Release);
    backend.persist_queue_now();
    backend.engine.shutdown();
    let app_m = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(win) = app_m.get_webview_window("main") {
            let _ = win.destroy();
        }
        app_m.exit(0);
    });
}

fn setup_tray(
    app: &AppHandle,
    backend: &Arc<EclipseBackend>,
) -> Result<(TrayIcon, MenuItem<tauri::Wry>), String> {
    let status_item = MenuItem::with_id(app, "status", "No track playing", false, None::<&str>)
        .map_err(|e| e.to_string())?;
    let sep1 = PredefinedMenuItem::separator(app).map_err(|e| e.to_string())?;
    let open_item = MenuItem::with_id(app, "open", "Open Lunaria Eclipse", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let play_item = MenuItem::with_id(app, "play_pause", "Play / Pause", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let next_item = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let prev_item = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let sep2 = PredefinedMenuItem::separator(app).map_err(|e| e.to_string())?;
    let kill_ui_item = MenuItem::with_id(app, "kill_ui", "Kill UI -> Tray", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit Lunaria Eclipse", true, None::<&str>)
        .map_err(|e| e.to_string())?;

    let menu = Menu::with_items(
        app,
        &[
            &status_item,
            &sep1,
            &open_item,
            &play_item,
            &next_item,
            &prev_item,
            &sep2,
            &kill_ui_item,
            &quit_item,
        ],
    )
    .map_err(|e| e.to_string())?;

    let mut tray_builder = TrayIconBuilder::with_id("eclipse-tray")
        .menu(&menu)
        .tooltip("")
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    let backend_menu = Arc::clone(backend);
    tray_builder = tray_builder.on_menu_event(move |app_handle, event| match event.id.as_ref() {
        "open" => {
            let app_m = app_handle.clone();
            let b_m = Arc::clone(&backend_menu);
            let _ = app_handle.run_on_main_thread(move || {
                spawn_or_focus_main_window(&app_m, &b_m);
            });
        }
        "play_pause" => {
            let _ = backend_menu.toggle_play_pause();
            emit_state_if_open(app_handle, &backend_menu);
        }
        "next" => {
            backend_menu.next_track_internal(false);
            emit_state_if_open(app_handle, &backend_menu);
        }
        "prev" => {
            backend_menu.prev_track_internal();
            emit_state_if_open(app_handle, &backend_menu);
        }
        "kill_ui" => {
            teardown_main_webview(app_handle, &backend_menu);
        }
        "quit" => {
            quit_host_cleanly(app_handle, &backend_menu);
        }
        _ => {}
    });

    let backend_click = Arc::clone(backend);
    tray_builder = tray_builder.on_tray_icon_event(move |tray, event| {
        let should_open = matches!(
            event,
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } | TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            }
        );
        if should_open {
            let app_handle = tray.app_handle().clone();
            let b_m = Arc::clone(&backend_click);
            let _ = tray.app_handle().run_on_main_thread(move || {
                spawn_or_focus_main_window(&app_handle, &b_m);
            });
        }
    });

    let tray = tray_builder.build(app).map_err(|e| e.to_string())?;
    Ok((tray, status_item))
}

fn spawn_background_loop(
    app: AppHandle,
    backend: Arc<EclipseBackend>,
    shell_rx: crossbeam_channel::Receiver<ShellCommand>,
    tray: TrayIcon,
    status_item: MenuItem<tauri::Wry>,
) {
    std::thread::Builder::new()
        .name("eclipse-telemetry".to_owned())
        .spawn(move || {
            let mut last_tray_text = String::new();
            let mut last_status = String::new();
            let mut last_track_id: Option<String> = None;
            let mut tick_count: u64 = 0;

            loop {
                if backend.quit_requested.load(Ordering::Acquire) {
                    break;
                }

                while let Ok(cmd) = shell_rx.try_recv() {
                    match cmd {
                        ShellCommand::OpenPaths(paths) => {
                            open_external_paths_and_scan(&backend, &paths, Some(&app));
                            let app_m = app.clone();
                            let b_m = Arc::clone(&backend);
                            let _ = app.run_on_main_thread(move || {
                                spawn_or_focus_main_window(&app_m, &b_m);
                            });
                        }
                        ShellCommand::ShowWindow | ShellCommand::ToggleWindow => {
                            let app_m = app.clone();
                            let b_m = Arc::clone(&backend);
                            let _ = app.run_on_main_thread(move || {
                                spawn_or_focus_main_window(&app_m, &b_m);
                            });
                        }
                        ShellCommand::TogglePlayPause => {
                            let _ = backend.toggle_play_pause();
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::Play => {
                            let _ = backend.engine.play();
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::Pause => {
                            let _ = backend.engine.pause();
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::Stop => {
                            let _ = backend.engine.stop();
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::Next => {
                            backend.next_track_internal(false);
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::Previous => {
                            backend.prev_track_internal();
                            emit_state_if_open(&app, &backend);
                        }
                        ShellCommand::QuitApp => {
                            quit_host_cleanly(&app, &backend);
                            return;
                        }
                        _ => {}
                    }
                }

                let (track_advanced, tick) = backend.tick_background();
                let ui_open = app.get_webview_window("main").is_some();

                if ui_open {
                    if track_advanced
                        || tick.status != last_status
                        || tick.current_track_id != last_track_id
                    {
                        last_status = tick.status.clone();
                        last_track_id = tick.current_track_id.clone();
                        emit_state_if_open(&app, &backend);
                    }
                    let _ = app.emit("eclipse://tick", &tick);
                }

                // Refresh tray status roughly every 4 ticks when playing or whenever UI/track changes.
                if tick_count.is_multiple_of(4) || track_advanced {
                    let track_label = {
                        let st = backend.state.lock().ok();
                        st.as_ref().and_then(|s| {
                            s.current_index
                                .and_then(|idx| s.queue_ids.get(idx).copied())
                                .and_then(|id| s.tracks.iter().find(|t| t.id.0 == id))
                                .map(|t| format!("{} - {}", t.title, t.artist))
                        })
                    };
                    let next_tray_text = track_label.unwrap_or_default();
                    if next_tray_text != last_tray_text {
                        last_tray_text = next_tray_text.clone();
                        let tooltip =
                            (!next_tray_text.is_empty()).then_some(next_tray_text.as_str());
                        let _ = tray.set_tooltip(tooltip);
                        let status_text = if next_tray_text.is_empty() {
                            "No track playing"
                        } else {
                            next_tray_text.as_str()
                        };
                        let _ = status_item.set_text(status_text);
                    }
                }

                tick_count = tick_count.wrapping_add(1);
                let sleep_ms = if tick.is_playing && ui_open {
                    100
                } else if tick.is_playing || ui_open {
                    250
                } else {
                    900
                };
                std::thread::sleep(Duration::from_millis(sleep_ms));
            }
        })
        .ok();
}

fn serve_lunaria_artwork(
    art_dir: &Path,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    let raw_path = request.uri().path().trim_start_matches('/');
    let decoded = percent_decode_path(raw_path);
    let clean_name = decoded.trim();

    if clean_name.is_empty()
        || clean_name.contains("..")
        || clean_name.contains('/')
        || clean_name.contains('\\')
    {
        return tauri::http::Response::builder()
            .status(400)
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .unwrap_or_default();
    }

    let file_path = art_dir.join(clean_name);
    match fs::read(&file_path) {
        Ok(bytes) => {
            let ext = Path::new(clean_name)
                .extension()
                .and_then(|e| e.to_str())
                .map(|s| s.to_ascii_lowercase())
                .unwrap_or_default();
            let mime = match ext.as_str() {
                "png" => "image/png",
                "webp" => "image/webp",
                _ => "image/jpeg",
            };
            tauri::http::Response::builder()
                .status(200)
                .header("Content-Type", mime)
                .header("Access-Control-Allow-Origin", "*")
                .header("Cache-Control", "public, max-age=31536000, immutable")
                .body(bytes)
                .unwrap_or_default()
        }
        Err(_) => tauri::http::Response::builder()
            .status(404)
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .unwrap_or_default(),
    }
}

fn main() {
    let start_minimized = std::env::args().any(|a| a.eq_ignore_ascii_case("--minimized"));
    let cli_paths: Vec<PathBuf> = std::env::args_os()
        .skip(1)
        .filter(|arg| !arg.to_string_lossy().starts_with("--"))
        .map(PathBuf::from)
        .filter(|p| p.exists())
        .collect();
    let had_cli_paths = !cli_paths.is_empty();

    let (shell_tx, shell_rx) = crossbeam_channel::unbounded::<ShellCommand>();
    let _single_guard = match acquire_or_forward("LunariaEclipseTauriV1", &cli_paths, shell_tx) {
        Ok(SingleInstanceOutcome::Primary(guard)) => Some(guard),
        Ok(SingleInstanceOutcome::ForwardedToExisting) => return,
        Err(_) => None,
    };

    let backend = EclipseBackend::new().expect("failed to initialize Lunaria Eclipse backend");
    if !cli_paths.is_empty() {
        open_external_paths_and_scan(&backend, &cli_paths, None);
    }

    let art_dir = backend.storage_paths.artwork_cache_dir.clone();
    let backend_setup = Arc::clone(&backend);
    let backend_run = Arc::clone(&backend);

    let app = tauri::Builder::default()
        .manage(Arc::clone(&backend))
        .register_uri_scheme_protocol("lunaria-art", move |_ctx, request| {
            serve_lunaria_artwork(&art_dir, request)
        })
        .invoke_handler(tauri::generate_handler![
            backend::get_full_state,
            backend::get_lyrics,
            backend::search_tracks,
            backend::play_track,
            backend::play_track_list,
            backend::toggle_play,
            backend::next_track,
            backend::prev_track,
            backend::seek_ms,
            backend::set_volume,
            backend::toggle_mute,
            backend::set_speed,
            backend::toggle_shuffle,
            backend::cycle_repeat,
            backend::toggle_favorite,
            backend::remove_from_queue,
            backend::clear_queue,
            backend::add_folder_dialog,
            backend::open_files_dialog,
            backend::remove_folder,
            backend::rescan_library,
            backend::set_equalizer,
            backend::apply_eq_preset,
            backend::import_autoeq_dialog,
            backend::set_output_mode,
            backend::set_output_device,
            backend::save_device_eq,
            backend::apply_device_eq,
            backend::delete_device_eq,
            backend::save_track_tags_cmd,
            backend::set_ambient_glow,
            backend::set_discord_rpc,
            backend::update_settings,
            backend::add_excluded_folder,
            backend::pick_excluded_folder_dialog,
            backend::remove_excluded_folder,
            backend::reset_excluded_folders,
            backend::open_data_folder,
            backend::open_stream_overlay_preview,
            backend::clear_artwork_cache,
            backend::clear_status_banner,
            backend::close_to_tray,
            backend::quit_app,
        ])
        .setup(move |app| {
            let app_handle = app.handle().clone();
            let assets = app.asset_resolver();
            backend_setup
                .overlay
                .set_font_loader(move |path| assets.get(path.to_owned()).map(|font| font.bytes));
            let (tray, status_item) = setup_tray(&app_handle, &backend_setup)?;
            if !start_minimized || had_cli_paths {
                spawn_or_focus_main_window(&app_handle, &backend_setup);
            }
            backend_setup.maybe_kick_initial_scan(app_handle.clone());
            spawn_background_loop(app_handle, backend_setup, shell_rx, tray, status_item);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build Lunaria Eclipse Tauri runtime");

    app.run(move |_app_handle, event| {
        if let RunEvent::ExitRequested { api, .. } = event
            && !backend_run.quit_requested.load(Ordering::Acquire)
        {
            api.prevent_exit();
        }
    });
}
