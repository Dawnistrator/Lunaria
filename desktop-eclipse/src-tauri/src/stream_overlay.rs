//! Now-playing overlay for OBS and other streaming apps.
//!
//! When the user turns it on, Eclipse serves a few small pages on `127.0.0.1` that a streaming
//! app loads as a Browser Source. The listener never binds to a network address, so other devices
//! cannot reach it.
//!
//! Web pages open in a browser on the same PC can send requests to `127.0.0.1` too. Requests with
//! a foreign `Host` (DNS rebinding) or a cross-site `Sec-Fetch-Site` are therefore refused, and no
//! response allows cross-origin reads.

use std::borrow::Cow;
use std::fs;
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use lunaria_scanner::load_local_lyrics;
use serde::Serialize;

/// Fixed so that the URL saved in the streaming app keeps working after a restart.
pub const OVERLAY_PORT: u16 = 38_400;
/// The pages a streaming app can load, as `/{design}`.
pub const OVERLAY_DESIGNS: [&str; 4] = ["card", "vinyl", "bar", "lyrics"];

const MAX_CONNECTIONS: usize = 32;
const MAX_REQUEST_HEAD_BYTES: usize = 8 * 1024;
/// Longer than the page's poll interval, so one connection serves a page for as long as it is open.
const CONNECTION_IDLE_TIMEOUT: Duration = Duration::from_secs(5);
const START_RETRY_INTERVAL: Duration = Duration::from_secs(10);
const VIEWER_TIMEOUT: Duration = Duration::from_secs(3);
/// How long before the end of a song the next one is announced.
const NEXT_SONG_LEAD_MS: u64 = 15_000;

const OVERLAY_HTML: &str = include_str!("overlay/overlay.html");
const OVERLAY_CSS: &str = include_str!("overlay/overlay.css");
const OVERLAY_JS: &str = include_str!("overlay/overlay.js");

const CONTENT_SECURITY_POLICY: &str = "default-src 'none'; script-src 'self'; \
    style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; \
    base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

type FontLoader = Box<dyn Fn(&str) -> Option<Vec<u8>> + Send + Sync>;

/// The song shown in the overlay.
#[derive(Debug, Clone, PartialEq)]
pub struct NowPlaying {
    pub track_id: i64,
    /// Used to find the lyrics. Never sent to the page.
    pub file_path: PathBuf,
    pub title: String,
    pub artist: String,
    pub artwork_hash: Option<String>,
    pub accent_hex: String,
    /// Replaces the panel of [`OverlayLook`] while this song is shown.
    pub panel: PanelColor,
    pub is_playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub speed: f32,
    pub next: Option<NextSong>,
}

/// The song that plays after the current one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct NextSong {
    pub title: String,
    pub artist: String,
}

/// Appearance settings shared by every design.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct OverlayLook {
    /// Used while nothing is playing. A song brings its own, see [`NowPlaying::panel`].
    pub panel: PanelColor,
    /// Percent, from a clear panel (0) to a solid one (100).
    pub panel_opacity: u8,
    pub show_cover: bool,
    pub show_progress: bool,
}

impl Default for OverlayLook {
    fn default() -> Self {
        Self {
            panel: PanelColor::DARK,
            panel_opacity: 95,
            show_cover: true,
            show_progress: true,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct OverlayOptions {
    pub look: OverlayLook,
    /// When set, the song designs show each new song for this long and then hide.
    pub new_song_duration: Option<Duration>,
}

#[derive(Debug, Serialize)]
struct OverlayState<'a> {
    visible: bool,
    /// The song has been announced, so the song designs hide. The lyrics stay on screen.
    resting: bool,
    look: OverlayLook,
    #[serde(flatten)]
    song: Option<SongState<'a>>,
}

#[derive(Debug, Serialize)]
struct SongState<'a> {
    /// A string, because track IDs do not fit in a JavaScript number.
    track: String,
    playing: bool,
    title: &'a str,
    artist: &'a str,
    cover: Option<String>,
    accent: &'a str,
    position_ms: u64,
    duration_ms: u64,
    speed: f32,
    next: Option<&'a NextSong>,
}

/// Everything the pages draw from.
#[derive(Debug, Default)]
struct Screen {
    options: OverlayOptions,
    song: Option<(NowPlaying, Instant)>,
    /// The last song that started playing, and when. Pausing does not clear it, so resuming a song
    /// does not announce it again.
    announced: Option<(i64, Instant)>,
}

impl Screen {
    fn show(&mut self, song: Option<NowPlaying>, now: Instant) {
        if let Some(song) = song.as_ref().filter(|song| song.is_playing)
            && self.announced.is_none_or(|(id, _)| id != song.track_id)
        {
            self.announced = Some((song.track_id, now));
        }
        self.song = song.map(|song| (song, now));
    }

    fn state_at(&self, now: Instant) -> OverlayState<'_> {
        OverlayState {
            visible: self.song.is_some(),
            resting: self.is_resting(now),
            look: OverlayLook {
                panel: self
                    .song
                    .as_ref()
                    .map_or(self.options.look.panel, |(song, _)| song.panel),
                ..self.options.look
            },
            song: self
                .song
                .as_ref()
                .map(|(song, observed_at)| SongState::at(song, *observed_at, now)),
        }
    }

    fn is_resting(&self, now: Instant) -> bool {
        let Some(duration) = self.options.new_song_duration else {
            return false;
        };
        let current_id = self.song.as_ref().map(|(song, _)| song.track_id);
        self.announced.is_none_or(|(id, at)| {
            Some(id) != current_id || now.saturating_duration_since(at) >= duration
        })
    }
}

impl<'a> SongState<'a> {
    fn at(song: &'a NowPlaying, observed_at: Instant, now: Instant) -> Self {
        let mut position_ms = song.position_ms;
        if song.is_playing {
            let elapsed = now.saturating_duration_since(observed_at).as_secs_f64();
            position_ms =
                position_ms.saturating_add((elapsed * 1_000.0 * f64::from(song.speed)) as u64);
        }
        if song.duration_ms > 0 {
            position_ms = position_ms.min(song.duration_ms);
        }
        let is_ending = song.duration_ms > 0 && song.duration_ms - position_ms <= NEXT_SONG_LEAD_MS;
        Self {
            track: song.track_id.to_string(),
            playing: song.is_playing,
            title: &song.title,
            artist: &song.artist,
            cover: song
                .artwork_hash
                .as_deref()
                .filter(|hash| is_artwork_hash(hash))
                .map(|hash| format!("/cover/{hash}.jpg")),
            accent: &song.accent_hex,
            position_ms,
            duration_ms: song.duration_ms,
            speed: song.speed,
            next: song.next.as_ref().filter(|_| is_ending),
        }
    }
}

#[derive(Debug, Serialize)]
struct Lyrics {
    track: String,
    /// Empty when the song has no lyrics with timestamps.
    lines: Vec<LyricLineState>,
}

#[derive(Debug, Serialize)]
struct LyricLineState {
    at: u64,
    text: String,
    /// Empty unless the lyrics have a timestamp for each word.
    words: Vec<LyricWordState>,
}

#[derive(Debug, Serialize)]
struct LyricWordState {
    at: u64,
    text: String,
}

impl Lyrics {
    fn load(track_id: i64, audio_path: &Path) -> Self {
        let mut lines: Vec<LyricLineState> = load_local_lyrics(audio_path)
            .filter(|lyrics| lyrics.is_synced)
            .map(|lyrics| lyrics.lines)
            .unwrap_or_default()
            .into_iter()
            // Background vocals overlap the main line, and the overlay has room for one line.
            .filter(|line| !line.is_background)
            .map(|line| LyricLineState {
                at: line.timestamp_ms,
                text: line.text,
                words: line
                    .words
                    .into_iter()
                    .map(|word| LyricWordState {
                        at: word.start_ms,
                        text: word.text,
                    })
                    .collect(),
            })
            .collect();
        // Bilingual files repeat the timestamp for the translation. Keep the original line.
        lines.dedup_by_key(|line| line.at);
        Self {
            track: track_id.to_string(),
            lines,
        }
    }
}

struct Shared {
    artwork_dir: PathBuf,
    fonts: OnceLock<FontLoader>,
    screen: Mutex<Screen>,
    /// The `/lyrics.json` body for the last song whose lyrics were requested.
    lyrics: Mutex<Option<(i64, Vec<u8>)>>,
    last_viewed_at: Mutex<Option<Instant>>,
}

struct RunningServer {
    addr: SocketAddr,
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        // `accept` blocks, so one last connection wakes the thread and lets it see the stop flag.
        let woke = TcpStream::connect_timeout(&self.addr, Duration::from_millis(500)).is_ok();
        if let Some(thread) = self.thread.take()
            && woke
        {
            let _ = thread.join();
        }
    }
}

#[derive(Default)]
struct ServerSlot {
    running: Option<RunningServer>,
    last_attempt_at: Option<Instant>,
    error: Option<String>,
}

/// Owns the overlay's local server and the song it shows.
pub struct StreamOverlay {
    port: u16,
    shared: Arc<Shared>,
    slot: Mutex<ServerSlot>,
}

impl StreamOverlay {
    pub fn new(artwork_dir: PathBuf) -> Self {
        Self::with_port(artwork_dir, OVERLAY_PORT)
    }

    fn with_port(artwork_dir: PathBuf, port: u16) -> Self {
        Self {
            port,
            shared: Arc::new(Shared {
                artwork_dir,
                fonts: OnceLock::new(),
                screen: Mutex::new(Screen::default()),
                lyrics: Mutex::new(None),
                last_viewed_at: Mutex::new(None),
            }),
            slot: Mutex::new(ServerSlot::default()),
        }
    }

    /// Lets the pages use the fonts bundled with the app. Only the first call has an effect.
    pub fn set_font_loader(
        &self,
        loader: impl Fn(&str) -> Option<Vec<u8>> + Send + Sync + 'static,
    ) {
        let _ = self.shared.fonts.set(Box::new(loader));
    }

    /// Starts or stops the server to match `enabled`, retrying a failed start every few seconds.
    pub fn sync(&self, enabled: bool) {
        let mut slot = lock(&self.slot);
        if !enabled {
            if slot.running.is_some() || slot.last_attempt_at.is_some() {
                *slot = ServerSlot::default();
                *lock(&self.shared.last_viewed_at) = None;
            }
            return;
        }
        let now = Instant::now();
        let retry_due = slot
            .last_attempt_at
            .is_none_or(|last| now.saturating_duration_since(last) >= START_RETRY_INTERVAL);
        if slot.running.is_some() || !retry_due {
            return;
        }
        slot.last_attempt_at = Some(now);
        match self.start() {
            Ok(server) => {
                slot.running = Some(server);
                slot.error = None;
            }
            Err(error) => {
                slot.error = Some(match error.kind() {
                    io::ErrorKind::AddrInUse => {
                        format!("port {} is used by another app; retrying", self.port)
                    }
                    io::ErrorKind::PermissionDenied => {
                        format!("Windows blocked port {}; retrying", self.port)
                    }
                    _ => format!("could not start ({error}); retrying"),
                });
            }
        }
    }

    fn start(&self) -> io::Result<RunningServer> {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, self.port))?;
        let addr = listener.local_addr()?;
        let stop = Arc::new(AtomicBool::new(false));
        let thread = {
            let shared = Arc::clone(&self.shared);
            let stop = Arc::clone(&stop);
            std::thread::Builder::new()
                .name("eclipse-overlay".to_owned())
                .spawn(move || accept_connections(&listener, &shared, &stop))?
        };
        Ok(RunningServer {
            addr,
            stop,
            thread: Some(thread),
        })
    }

    /// Replaces the song shown in the overlay. `None` hides it.
    pub fn show(&self, song: Option<NowPlaying>) {
        lock(&self.shared.screen).show(song, Instant::now());
    }

    pub fn set_options(&self, options: OverlayOptions) {
        lock(&self.shared.screen).options = options;
    }

    /// Short status for Settings.
    pub fn status_label(&self) -> String {
        let slot = lock(&self.slot);
        if let Some(error) = &slot.error {
            return format!("Overlay: {error}");
        }
        if slot.running.is_none() {
            return "Overlay: off".to_owned();
        }
        let is_viewed =
            lock(&self.shared.last_viewed_at).is_some_and(|last| last.elapsed() <= VIEWER_TIMEOUT);
        if is_viewed {
            "Overlay: connected".to_owned()
        } else {
            "Overlay: ready, waiting for your streaming app".to_owned()
        }
    }
}

/// No update behind these locks can panic halfway, so a poisoned lock still holds usable data.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

struct ConnectionSlot(Arc<AtomicUsize>);

impl Drop for ConnectionSlot {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::AcqRel);
    }
}

fn accept_connections(listener: &TcpListener, shared: &Arc<Shared>, stop: &Arc<AtomicBool>) {
    let Ok(addr) = listener.local_addr() else {
        return;
    };
    let open_connections = Arc::new(AtomicUsize::new(0));
    for stream in listener.incoming() {
        if stop.load(Ordering::Acquire) {
            return;
        }
        let Ok(stream) = stream else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        if open_connections.fetch_add(1, Ordering::AcqRel) >= MAX_CONNECTIONS {
            open_connections.fetch_sub(1, Ordering::AcqRel);
            continue;
        }
        let slot = ConnectionSlot(Arc::clone(&open_connections));
        let shared = Arc::clone(shared);
        let stop = Arc::clone(stop);
        // If the thread cannot start, the closure is dropped, which closes the socket and frees
        // the slot.
        let _ = std::thread::Builder::new()
            .name("eclipse-overlay-client".to_owned())
            .spawn(move || {
                let _slot = slot;
                let _ = serve_connection(stream, &shared, &stop, addr.port());
            });
    }
}

fn serve_connection(
    mut stream: TcpStream,
    shared: &Shared,
    stop: &AtomicBool,
    port: u16,
) -> io::Result<()> {
    stream.set_read_timeout(Some(CONNECTION_IDLE_TIMEOUT))?;
    stream.set_write_timeout(Some(CONNECTION_IDLE_TIMEOUT))?;
    stream.set_nodelay(true)?;

    let mut buffer = Vec::with_capacity(1024);
    while let Some(head) = read_request_head(&mut stream, &mut buffer)? {
        if stop.load(Ordering::Acquire) {
            return Ok(());
        }
        let Some(request) = Request::parse(&head) else {
            return Response::text(400, "Bad request").write_to(&mut stream, true);
        };
        respond(&request, shared, port).write_to(&mut stream, request.close)?;
        if request.close {
            return Ok(());
        }
    }
    Ok(())
}

/// Returns the next request's head, or `None` when the client closed the connection.
fn read_request_head(stream: &mut TcpStream, buffer: &mut Vec<u8>) -> io::Result<Option<String>> {
    let mut chunk = [0_u8; 1024];
    loop {
        if let Some(end) = buffer.windows(4).position(|bytes| bytes == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&buffer[..end]).into_owned();
            buffer.drain(..end + 4);
            return Ok(Some(head));
        }
        if buffer.len() > MAX_REQUEST_HEAD_BYTES {
            return Err(io::ErrorKind::InvalidData.into());
        }
        let read = stream.read(&mut chunk)?;
        if read == 0 {
            return Ok(None);
        }
        buffer.extend_from_slice(&chunk[..read]);
    }
}

#[derive(Debug, PartialEq, Eq)]
struct Request<'a> {
    method: &'a str,
    path: &'a str,
    query: &'a str,
    host: &'a str,
    fetch_site: Option<&'a str>,
    close: bool,
}

impl<'a> Request<'a> {
    fn parse(head: &'a str) -> Option<Self> {
        let mut lines = head.split("\r\n");
        let mut request_line = lines.next()?.split(' ');
        let method = request_line.next()?;
        let target = request_line.next()?;
        if !request_line.next()?.starts_with("HTTP/1.") || !target.starts_with('/') {
            return None;
        }
        let (path, query) = target.split_once('?').unwrap_or((target, ""));
        let mut request = Self {
            method,
            path,
            query,
            host: "",
            fetch_site: None,
            close: false,
        };
        for line in lines {
            let (name, value) = line.split_once(':')?;
            let value = value.trim();
            if name.eq_ignore_ascii_case("host") {
                request.host = value;
            } else if name.eq_ignore_ascii_case("sec-fetch-site") {
                request.fetch_site = Some(value);
            } else if name.eq_ignore_ascii_case("connection") {
                request.close = value.eq_ignore_ascii_case("close");
            }
        }
        Some(request)
    }

    fn is_for_this_server(&self, port: u16) -> bool {
        self.host
            .rsplit_once(':')
            .is_some_and(|(name, request_port)| {
                (name == "127.0.0.1" || name.eq_ignore_ascii_case("localhost"))
                    && request_port == port.to_string()
            })
    }

    fn comes_from_another_site(&self) -> bool {
        self.fetch_site
            .is_some_and(|site| !matches!(site, "same-origin" | "none"))
    }
}

struct Response {
    status: u16,
    content_type: &'static str,
    cache_control: &'static str,
    body: Cow<'static, [u8]>,
}

impl Response {
    fn ok(content_type: &'static str, body: impl Into<Cow<'static, [u8]>>) -> Self {
        Self {
            status: 200,
            content_type,
            cache_control: "no-store",
            body: body.into(),
        }
    }

    fn cached(mut self) -> Self {
        self.cache_control = "private, max-age=86400";
        self
    }

    fn text(status: u16, message: &'static str) -> Self {
        Self {
            status,
            ..Self::ok("text/plain; charset=utf-8", message.as_bytes())
        }
    }

    fn write_to(&self, stream: &mut impl Write, close: bool) -> io::Result<()> {
        let reason = match self.status {
            200 => "OK",
            400 => "Bad Request",
            403 => "Forbidden",
            405 => "Method Not Allowed",
            _ => "Not Found",
        };
        let mut message = format!(
            "HTTP/1.1 {} {reason}\r\n\
             Content-Type: {}\r\n\
             Content-Length: {}\r\n\
             Cache-Control: {}\r\n\
             Content-Security-Policy: {CONTENT_SECURITY_POLICY}\r\n\
             Cross-Origin-Resource-Policy: same-origin\r\n\
             Referrer-Policy: no-referrer\r\n\
             X-Content-Type-Options: nosniff\r\n\
             Connection: {}\r\n\r\n",
            self.status,
            self.content_type,
            self.body.len(),
            self.cache_control,
            if close { "close" } else { "keep-alive" },
        )
        .into_bytes();
        message.extend_from_slice(&self.body);
        stream.write_all(&message)
    }
}

fn respond(request: &Request<'_>, shared: &Shared, port: u16) -> Response {
    if !request.is_for_this_server(port) {
        return Response::text(403, "Unknown host");
    }
    if request.method != "GET" {
        return Response::text(405, "Only GET is supported");
    }
    // The page itself holds no song data, so opening it from a link on another site is harmless.
    if is_design_page(request.path) {
        return Response::ok("text/html; charset=utf-8", OVERLAY_HTML.as_bytes());
    }
    if request.comes_from_another_site() {
        return Response::text(403, "Cross-site requests are not allowed");
    }
    match request.path {
        "/overlay.css" => Response::ok("text/css; charset=utf-8", OVERLAY_CSS.as_bytes()),
        "/overlay.js" => Response::ok("text/javascript; charset=utf-8", OVERLAY_JS.as_bytes()),
        "/state.json" => {
            let now = Instant::now();
            if request.query != "preview" {
                *lock(&shared.last_viewed_at) = Some(now);
            }
            match serde_json::to_vec(&lock(&shared.screen).state_at(now)) {
                Ok(body) => Response::ok("application/json", body),
                Err(_) => Response::text(404, "No state"),
            }
        }
        "/lyrics.json" => match read_current_lyrics(shared) {
            Some(body) => Response::ok("application/json", body),
            None => Response::text(404, "Nothing is playing"),
        },
        "/fonts/Inter-Regular.ttf" | "/fonts/Inter-SemiBold.ttf" => shared
            .fonts
            .get()
            .and_then(|load| load(request.path))
            .map_or_else(
                || Response::text(404, "Font not found"),
                |bytes| Response::ok("font/ttf", bytes).cached(),
            ),
        path => path
            .strip_prefix("/cover/")
            .and_then(|name| name.strip_suffix(".jpg"))
            .and_then(|hash| read_current_cover(shared, hash))
            .map_or_else(
                || Response::text(404, "Not found. Use /card, /vinyl, /bar, or /lyrics"),
                |bytes| Response::ok("image/jpeg", bytes).cached(),
            ),
    }
}

fn is_design_page(path: &str) -> bool {
    path.strip_prefix("/preview/")
        .or_else(|| path.strip_prefix('/'))
        .is_some_and(|design| OVERLAY_DESIGNS.contains(&design))
}

/// Reads the lyrics of the song being shown. The file is read here, on the client's thread, so a
/// slow disk cannot hold up playback updates.
fn read_current_lyrics(shared: &Shared) -> Option<Vec<u8>> {
    let (track_id, audio_path) = lock(&shared.screen)
        .song
        .as_ref()
        .map(|(song, _)| (song.track_id, song.file_path.clone()))?;
    let mut cached = lock(&shared.lyrics);
    if let Some((cached_id, body)) = cached.as_ref()
        && *cached_id == track_id
    {
        return Some(body.clone());
    }
    let body = serde_json::to_vec(&Lyrics::load(track_id, &audio_path)).ok()?;
    *cached = Some((track_id, body.clone()));
    Some(body)
}

/// Reads the cover of the song being shown. Any other name is refused, so a request cannot list
/// the library or reach other files.
fn read_current_cover(shared: &Shared, requested_hash: &str) -> Option<Vec<u8>> {
    let is_current = lock(&shared.screen)
        .song
        .as_ref()
        .and_then(|(song, _)| song.artwork_hash.as_deref())
        .is_some_and(|hash| hash == requested_hash);
    if !is_current || !is_artwork_hash(requested_hash) {
        return None;
    }
    fs::read(shared.artwork_dir.join(format!("{requested_hash}.jpg"))).ok()
}

fn is_artwork_hash(hash: &str) -> bool {
    (16..=128).contains(&hash.len()) && hash.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// The text colors in `overlay.css`.
const LIGHT_TEXT: [u8; 3] = [0xF2, 0xF0, 0xF5];
const DARK_TEXT: [u8; 3] = [0x1C, 0x19, 0x22];
/// How much of the cover's color goes into the panel. More would leave too little contrast for the
/// text on very light or very dark covers.
const COVER_TINT_PERCENT: u32 = 24;

/// The color behind the overlay's text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct PanelColor {
    pub rgb: [u8; 3],
    /// The text on a light panel is dark, and on a dark panel light.
    pub is_light: bool,
}

impl PanelColor {
    pub const DARK: Self = Self {
        rgb: [0x12, 0x10, 0x16],
        is_light: false,
    };
    pub const LIGHT: Self = Self {
        rgb: [0xFA, 0xF9, 0xFC],
        is_light: true,
    };
}

/// Where the panel takes its color from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PanelSource {
    /// Dark, or light with the light theme.
    Theme,
    /// The album cover of each song, darkened or lightened to the theme.
    Cover,
    /// A color the user picked. The text turns dark or light to stay readable on it.
    Custom([u8; 3]),
}

impl PanelSource {
    /// Reads the saved setting. An unknown name or a malformed color falls back to the theme.
    pub fn from_setting(name: &str, custom_hex: &str) -> Self {
        match name {
            "cover" => Self::Cover,
            "custom" => parse_hex_rgb(custom_hex).map_or(Self::Theme, Self::Custom),
            _ => Self::Theme,
        }
    }
}

/// Picks the panel color. `cover_argb` is the color of the song's cover, if it has one.
pub fn overlay_panel(
    source: PanelSource,
    light_theme: bool,
    cover_argb: Option<u32>,
) -> PanelColor {
    let theme = if light_theme {
        PanelColor::LIGHT
    } else {
        PanelColor::DARK
    };
    match source {
        PanelSource::Theme => theme,
        PanelSource::Cover => cover_argb.map_or(theme, |argb| PanelColor {
            rgb: mix(argb_to_rgb(argb), theme.rgb, COVER_TINT_PERCENT),
            is_light: light_theme,
        }),
        PanelSource::Custom(rgb) => PanelColor {
            rgb,
            is_light: contrast_ratio(DARK_TEXT, rgb) > contrast_ratio(LIGHT_TEXT, rgb),
        },
    }
}

/// Picks the overlay accent: the user's own color, or the cover's color moved away from the panel's
/// so that it stays readable.
pub fn overlay_accent(
    custom_hex: &str,
    cover_argb: Option<u32>,
    fallback_hex: &str,
    light_panel: bool,
) -> String {
    if !custom_hex.is_empty() {
        return custom_hex.to_owned();
    }
    let base = cover_argb
        .map(argb_to_rgb)
        .or_else(|| parse_hex_rgb(fallback_hex))
        .unwrap_or([0x82, 0x7C, 0x8C]);
    let target = if light_panel {
        DARK_TEXT
    } else {
        [0xF8, 0xF7, 0xFB]
    };
    let [red, green, blue] = mix(base, target, 46);
    format!("#{red:02x}{green:02x}{blue:02x}")
}

/// Blends `percent` of `color` into `base`.
fn mix(color: [u8; 3], base: [u8; 3], percent: u32) -> [u8; 3] {
    std::array::from_fn(|i| {
        let channel = (u32::from(color[i]) * percent + u32::from(base[i]) * (100 - percent)) / 100;
        u8::try_from(channel).unwrap_or(u8::MAX)
    })
}

fn argb_to_rgb(argb: u32) -> [u8; 3] {
    let [_, red, green, blue] = argb.to_be_bytes();
    [red, green, blue]
}

/// Reads `#rrggbb`.
fn parse_hex_rgb(hex: &str) -> Option<[u8; 3]> {
    let digits = hex.trim().strip_prefix('#')?;
    if digits.len() != 6 || !digits.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    u32::from_str_radix(digits, 16).ok().map(argb_to_rgb)
}

/// The WCAG contrast ratio, from 1 (none) to 21 (black on white).
fn contrast_ratio(first: [u8; 3], second: [u8; 3]) -> f64 {
    let (first, second) = (relative_luminance(first), relative_luminance(second));
    (first.max(second) + 0.05) / (first.min(second) + 0.05)
}

fn relative_luminance(rgb: [u8; 3]) -> f64 {
    let [red, green, blue] = rgb.map(|channel| {
        let value = f64::from(channel) / 255.0;
        if value <= 0.040_45 {
            value / 12.92
        } else {
            ((value + 0.055) / 1.055).powf(2.4)
        }
    });
    0.2126 * red + 0.7152 * green + 0.0722 * blue
}

#[cfg(test)]
mod tests {
    use super::*;

    const HASH: &str = "039ffc539b0c68c3d2246bb6b3b06e218e35c7d2da50597c9f7ce90b18b85367";

    fn song() -> NowPlaying {
        NowPlaying {
            track_id: 5_224_493_610_678_442_100,
            file_path: PathBuf::from("song.flac"),
            title: "Back To U \"Live\"".to_owned(),
            artist: "SLANDER & William Black".to_owned(),
            artwork_hash: Some(HASH.to_owned()),
            accent_hex: "#c9b8e0".to_owned(),
            panel: PanelColor::DARK,
            is_playing: true,
            position_ms: 60_000,
            duration_ms: 180_000,
            speed: 1.0,
            next: None,
        }
    }

    fn json_at(screen: &Screen, now: Instant) -> serde_json::Value {
        serde_json::to_value(screen.state_at(now)).expect("serialize state")
    }

    struct TestServer {
        overlay: StreamOverlay,
        artwork_dir: PathBuf,
    }

    impl TestServer {
        fn start(name: &str) -> Self {
            let artwork_dir = std::env::temp_dir().join(format!(
                "lunaria_eclipse_overlay_{name}_{}",
                std::process::id()
            ));
            fs::create_dir_all(&artwork_dir).expect("create artwork dir");
            fs::write(artwork_dir.join(format!("{HASH}.jpg")), b"cover").expect("write cover");
            let overlay = StreamOverlay::with_port(artwork_dir.clone(), 0);
            overlay.set_font_loader(|path| Some(path.as_bytes().to_vec()));
            overlay.sync(true);
            Self {
                overlay,
                artwork_dir,
            }
        }

        fn addr(&self) -> SocketAddr {
            lock(&self.overlay.slot)
                .running
                .as_ref()
                .expect("server is running")
                .addr
        }

        fn get(&self, path: &str) -> (u16, String) {
            self.send(path, &self.addr().to_string(), "")
        }

        fn get_json(&self, path: &str) -> serde_json::Value {
            let (status, body) = self.get(path);
            assert_eq!(status, 200, "{path}");
            serde_json::from_str(&body).expect("valid JSON")
        }

        fn send(&self, path: &str, host: &str, extra_headers: &str) -> (u16, String) {
            let mut stream = TcpStream::connect(self.addr()).expect("connect");
            write!(
                stream,
                "GET {path} HTTP/1.1\r\nHost: {host}\r\n{extra_headers}Connection: close\r\n\r\n"
            )
            .expect("send request");
            let mut response = String::new();
            stream.read_to_string(&mut response).expect("read response");
            let status = response[9..12].parse().expect("status code");
            let body = response.split_once("\r\n\r\n").expect("response body").1;
            (status, body.to_owned())
        }
    }

    impl Drop for TestServer {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.artwork_dir);
        }
    }

    #[test]
    fn overlay_serves_its_pages_and_the_playing_song() {
        let server = TestServer::start("song");
        for path in ["/card", "/vinyl", "/bar", "/lyrics", "/preview/card"] {
            let (status, body) = server.get(path);
            assert_eq!(status, 200, "{path}");
            assert!(body.contains("/overlay.js"), "{path}");
        }
        let empty = server.get_json("/state.json");
        assert_eq!(empty["visible"], false);
        assert!(empty.get("title").is_none());

        server.overlay.show(Some(song()));
        let state = server.get_json("/state.json");
        assert_eq!(state["visible"], true);
        assert_eq!(state["resting"], false);
        assert_eq!(state["track"], "5224493610678442100");
        assert_eq!(state["title"], "Back To U \"Live\"");
        assert_eq!(state["artist"], "SLANDER & William Black");
        assert_eq!(state["cover"], format!("/cover/{HASH}.jpg"));
        assert_eq!(server.get(&format!("/cover/{HASH}.jpg")).1, "cover");
        assert_eq!(server.get("/fonts/Inter-Regular.ttf").0, 200);
    }

    #[test]
    fn overlay_only_serves_the_current_cover() {
        let server = TestServer::start("covers");
        let cover = format!("/cover/{HASH}.jpg");
        assert_eq!(server.get(&cover).0, 404, "nothing is playing");

        server.overlay.show(Some(song()));
        let other = HASH.replace('0', "1");
        fs::write(server.artwork_dir.join(format!("{other}.jpg")), b"other").expect("write cover");
        for path in [
            format!("/cover/{other}.jpg"),
            "/cover/../lunaria.db".to_owned(),
            "/cover/..%5Clunaria.db.jpg".to_owned(),
            "/fonts/../index.html".to_owned(),
            "/preview/".to_owned(),
            "/preview/settings".to_owned(),
            "/".to_owned(),
        ] {
            assert_eq!(server.get(&path).0, 404, "{path}");
        }
    }

    #[test]
    fn overlay_refuses_requests_from_other_websites() {
        let server = TestServer::start("origins");
        server.overlay.show(Some(song()));
        let host = server.addr().to_string();
        let localhost = format!("localhost:{}", server.addr().port());

        assert_eq!(server.send("/state.json", &localhost, "").0, 200);
        assert_eq!(
            server
                .send("/state.json", &host, "Sec-Fetch-Site: same-origin\r\n")
                .0,
            200
        );
        for (request_host, headers) in [
            ("attacker.example", ""),
            ("127.0.0.1:1", ""),
            ("", ""),
            (host.as_str(), "Sec-Fetch-Site: cross-site\r\n"),
            (host.as_str(), "sec-fetch-site: same-site\r\n"),
        ] {
            for path in ["/state.json", "/lyrics.json"] {
                let (status, body) = server.send(path, request_host, headers);
                assert_eq!(status, 403, "{path} {request_host} {headers}");
                assert!(!body.contains("SLANDER"));
            }
        }
    }

    #[test]
    fn overlay_keeps_a_connection_open_between_polls_and_rejects_other_methods() {
        let server = TestServer::start("keepalive");
        let mut stream = TcpStream::connect(server.addr()).expect("connect");
        let host = server.addr();
        for (method, expected) in [("GET", "200"), ("GET", "200"), ("POST", "405")] {
            write!(
                stream,
                "{method} /state.json HTTP/1.1\r\nHost: {host}\r\n\r\n"
            )
            .expect("send request");
            let mut buffer = [0_u8; 2048];
            let read = stream.read(&mut buffer).expect("read response");
            let response = String::from_utf8_lossy(&buffer[..read]);
            assert_eq!(&response[9..12], expected);
        }
    }

    #[test]
    fn overlay_stops_listening_when_turned_off_and_can_restart() {
        let server = TestServer::start("restart");
        let addr = server.addr();
        assert!(server.overlay.status_label().contains("waiting"));
        server.get("/state.json?preview");
        assert!(server.overlay.status_label().contains("waiting"));
        server.get("/state.json");
        assert_eq!(server.overlay.status_label(), "Overlay: connected");

        server.overlay.sync(false);
        assert_eq!(server.overlay.status_label(), "Overlay: off");
        assert!(TcpStream::connect_timeout(&addr, Duration::from_millis(500)).is_err());

        server.overlay.sync(true);
        assert_eq!(server.get("/card").0, 200);
    }

    #[test]
    fn overlay_reports_a_port_used_by_another_app() {
        let taken = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).expect("bind");
        let port = taken.local_addr().expect("address").port();
        let overlay = StreamOverlay::with_port(PathBuf::new(), port);
        overlay.sync(true);
        assert_eq!(
            overlay.status_label(),
            format!("Overlay: port {port} is used by another app; retrying")
        );
    }

    #[test]
    fn overlay_position_advances_only_while_playing() {
        let start = Instant::now();
        let position_after = |song: NowPlaying, elapsed_ms: u64| {
            SongState::at(&song, start, start + Duration::from_millis(elapsed_ms)).position_ms
        };
        assert_eq!(position_after(song(), 1_000), 61_000);
        let faster = NowPlaying {
            speed: 2.0,
            ..song()
        };
        assert_eq!(position_after(faster, 1_000), 62_000);
        let paused = NowPlaying {
            is_playing: false,
            ..song()
        };
        assert_eq!(position_after(paused, 1_000), 60_000);
        assert_eq!(position_after(song(), 600_000), 180_000);
    }

    #[test]
    fn overlay_announces_the_next_song_only_near_the_end() {
        let next = NextSong {
            title: "Lost".to_owned(),
            artist: "Dabin".to_owned(),
        };
        let now = Instant::now();
        let announced_at = |position_ms: u64, duration_ms: u64| {
            let song = NowPlaying {
                position_ms,
                duration_ms,
                next: Some(next.clone()),
                ..song()
            };
            SongState::at(&song, now, now).next.cloned()
        };
        assert_eq!(announced_at(164_999, 180_000), None);
        assert_eq!(announced_at(165_000, 180_000), Some(next.clone()));
        assert_eq!(announced_at(180_000, 180_000), Some(next.clone()));
        assert_eq!(announced_at(5_000, 0), None, "the length is unknown");
    }

    #[test]
    fn overlay_rests_after_a_new_song_was_announced() {
        let start = Instant::now();
        let after = |seconds: u64| start + Duration::from_secs(seconds);
        let mut screen = Screen::default();
        screen.show(Some(song()), start);
        assert_eq!(json_at(&screen, after(60))["resting"], false, "always on");

        screen.options.new_song_duration = Some(Duration::from_secs(8));
        assert_eq!(json_at(&screen, after(7))["resting"], false);
        assert_eq!(json_at(&screen, after(8))["resting"], true);

        screen.show(None, after(20));
        screen.show(Some(song()), after(30));
        assert_eq!(json_at(&screen, after(31))["resting"], true, "resumed");

        let next_song = |is_playing| NowPlaying {
            track_id: 2,
            is_playing,
            ..song()
        };
        screen.show(Some(next_song(false)), after(40));
        assert_eq!(json_at(&screen, after(41))["resting"], true, "still paused");
        screen.show(Some(next_song(true)), after(50));
        assert_eq!(json_at(&screen, after(51))["resting"], false);
        assert_eq!(json_at(&screen, after(58))["resting"], true);
    }

    #[test]
    fn overlay_state_carries_the_look_and_the_panel_of_the_song() {
        let server = TestServer::start("look");
        server.overlay.set_options(OverlayOptions {
            look: OverlayLook {
                panel: PanelColor::LIGHT,
                panel_opacity: 40,
                show_cover: false,
                show_progress: false,
            },
            new_song_duration: None,
        });
        assert_eq!(
            server.get_json("/state.json")["look"],
            serde_json::json!({
                "panel": { "rgb": [250, 249, 252], "is_light": true },
                "panel_opacity": 40,
                "show_cover": false,
                "show_progress": false,
            }),
            "nothing is playing"
        );

        server.overlay.show(Some(NowPlaying {
            panel: PanelColor {
                rgb: [59, 19, 28],
                is_light: false,
            },
            ..song()
        }));
        let state = server.get_json("/state.json");
        assert_eq!(
            state["look"]["panel"],
            serde_json::json!({ "rgb": [59, 19, 28], "is_light": false })
        );
        assert_eq!(state["look"]["panel_opacity"], 40);
    }

    #[test]
    fn overlay_panel_follows_the_theme_the_cover_or_the_custom_color() {
        let red_cover = Some(0xFFC0_2030);
        assert_eq!(
            overlay_panel(PanelSource::Theme, false, red_cover),
            PanelColor::DARK
        );
        assert_eq!(
            overlay_panel(PanelSource::Theme, true, red_cover),
            PanelColor::LIGHT
        );
        assert_eq!(
            overlay_panel(PanelSource::Cover, true, None),
            PanelColor::LIGHT,
            "the song has no cover"
        );
        assert_eq!(
            overlay_panel(PanelSource::Cover, false, red_cover),
            PanelColor {
                rgb: [59, 19, 28],
                is_light: false
            }
        );
        assert_eq!(
            overlay_panel(PanelSource::Cover, true, red_cover),
            PanelColor {
                rgb: [236, 196, 203],
                is_light: true
            }
        );

        let text_is_dark_on =
            |rgb| overlay_panel(PanelSource::Custom(rgb), false, red_cover).is_light;
        assert!(text_is_dark_on([0xFF, 0xFF, 0xFF]));
        assert!(text_is_dark_on([0xF5, 0xC5, 0x18]), "yellow");
        assert!(!text_is_dark_on([0x00, 0x00, 0x00]));
        assert!(!text_is_dark_on([0x1E, 0x3A, 0x5F]), "navy");
        assert!(!text_is_dark_on([0xC0, 0x39, 0x2B]), "red");
        assert_eq!(
            overlay_panel(PanelSource::Custom([0x1E, 0x3A, 0x5F]), true, red_cover).rgb,
            [0x1E, 0x3A, 0x5F],
            "a custom color is used as it is"
        );
    }

    #[test]
    fn overlay_cover_panel_keeps_the_text_readable() {
        let covers = [
            0xFFFF_FFFF,
            0xFF00_0000,
            0xFF80_8080,
            0xFFFF_0000,
            0xFF00_FF00,
            0xFF00_00FF,
            0xFFFF_FF00,
            0xFF00_FFFF,
        ];
        for cover in covers {
            for light_theme in [false, true] {
                let panel = overlay_panel(PanelSource::Cover, light_theme, Some(cover));
                let text = if panel.is_light {
                    DARK_TEXT
                } else {
                    LIGHT_TEXT
                };
                let ratio = contrast_ratio(text, panel.rgb);
                assert!(ratio >= 7.0, "{cover:08x}, light {light_theme}: {ratio:.2}");
            }
        }
    }

    #[test]
    fn panel_source_reads_the_saved_setting() {
        assert_eq!(
            PanelSource::from_setting("theme", "#ff8800"),
            PanelSource::Theme
        );
        assert_eq!(PanelSource::from_setting("cover", ""), PanelSource::Cover);
        assert_eq!(
            PanelSource::from_setting("custom", " #FF8800 "),
            PanelSource::Custom([0xFF, 0x88, 0x00])
        );
        for malformed in ["", "ff8800", "#ff880", "#ff88001", "#gg8800", "#+f8800"] {
            assert_eq!(
                PanelSource::from_setting("custom", malformed),
                PanelSource::Theme,
                "{malformed}"
            );
        }
        assert_eq!(
            PanelSource::from_setting("rainbow", "#ff8800"),
            PanelSource::Theme
        );
    }

    #[test]
    fn overlay_serves_synced_lyrics_of_the_playing_song() {
        let server = TestServer::start("lyrics");
        assert_eq!(server.get("/lyrics.json").0, 404, "nothing is playing");

        let play = |track_id: i64, name: &str, lrc: Option<&str>| {
            let file_path = server.artwork_dir.join(format!("{name}.flac"));
            if let Some(lrc) = lrc {
                fs::write(file_path.with_extension("lrc"), lrc).expect("write lyrics");
            }
            server.overlay.show(Some(NowPlaying {
                track_id,
                file_path,
                ..song()
            }));
            server.get_json("/lyrics.json")
        };

        let lyrics = play(
            1,
            "synced",
            Some(
                "[00:01.00]First\n[00:01.00]Pertama\n[00:02.00]bg:ooh\n\
                 [00:03.00]<00:03.00>Two <00:03.50>words\n",
            ),
        );
        assert_eq!(
            lyrics,
            serde_json::json!({
                "track": "1",
                "lines": [
                    { "at": 1_000, "text": "First", "words": [] },
                    { "at": 3_000, "text": "Two words", "words": [
                        { "at": 3_000, "text": "Two " },
                        { "at": 3_500, "text": "words" },
                    ] },
                ],
            })
        );

        for (track_id, name, lrc) in [(2, "plain", Some("No\ntimestamps")), (3, "none", None)] {
            let lyrics = play(track_id, name, lrc);
            assert_eq!(lyrics["track"], track_id.to_string(), "{name}");
            assert_eq!(lyrics["lines"], serde_json::json!([]), "{name}");
        }
    }

    #[test]
    fn overlay_accent_prefers_the_custom_color_then_the_cover() {
        assert_eq!(
            overlay_accent("#ff8800", Some(0xFF00_0000), "#827c8c", false),
            "#ff8800"
        );
        assert_eq!(
            overlay_accent("", Some(0xFF00_0000), "#827c8c", false),
            "#858587"
        );
        assert_eq!(overlay_accent("", None, "#ffffff", false), "#fbfafc");
    }

    #[test]
    fn overlay_accent_is_darkened_on_a_light_panel() {
        assert_eq!(
            overlay_accent("#ff8800", Some(0xFF00_0000), "#827c8c", true),
            "#ff8800"
        );
        assert_eq!(
            overlay_accent("", Some(0xFFFF_FFFF), "#827c8c", true),
            "#848287"
        );
    }
}
