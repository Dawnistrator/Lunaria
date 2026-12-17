//! Now-playing overlay for OBS and other streaming apps.
//!
//! When the user turns it on, Eclipse serves three small pages on `127.0.0.1` that a streaming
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
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock, PoisonError};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde::Serialize;

/// Fixed so that the URL saved in the streaming app keeps working after a restart.
pub const OVERLAY_PORT: u16 = 38_400;

const MAX_CONNECTIONS: usize = 32;
const MAX_REQUEST_HEAD_BYTES: usize = 8 * 1024;
/// Longer than the page's poll interval, so one connection serves a page for as long as it is open.
const CONNECTION_IDLE_TIMEOUT: Duration = Duration::from_secs(5);
const START_RETRY_INTERVAL: Duration = Duration::from_secs(10);
const VIEWER_TIMEOUT: Duration = Duration::from_secs(3);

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
    pub title: String,
    pub artist: String,
    pub artwork_hash: Option<String>,
    pub accent_hex: String,
    pub is_playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub speed: f32,
}

#[derive(Debug, Serialize)]
#[serde(untagged)]
enum OverlayState {
    Hidden {
        visible: bool,
    },
    Shown {
        visible: bool,
        playing: bool,
        title: String,
        artist: String,
        cover: Option<String>,
        accent: String,
        position_ms: u64,
        duration_ms: u64,
        speed: f32,
    },
}

impl OverlayState {
    fn at(song: Option<&(NowPlaying, Instant)>, now: Instant) -> Self {
        let Some((song, observed_at)) = song else {
            return Self::Hidden { visible: false };
        };
        let mut position_ms = song.position_ms;
        if song.is_playing {
            let elapsed = now.saturating_duration_since(*observed_at).as_secs_f64();
            position_ms =
                position_ms.saturating_add((elapsed * 1_000.0 * f64::from(song.speed)) as u64);
        }
        if song.duration_ms > 0 {
            position_ms = position_ms.min(song.duration_ms);
        }
        Self::Shown {
            visible: true,
            playing: song.is_playing,
            title: song.title.clone(),
            artist: song.artist.clone(),
            cover: song
                .artwork_hash
                .as_deref()
                .filter(|hash| is_artwork_hash(hash))
                .map(|hash| format!("/cover/{hash}.jpg")),
            accent: song.accent_hex.clone(),
            position_ms,
            duration_ms: song.duration_ms,
            speed: song.speed,
        }
    }
}

struct Shared {
    artwork_dir: PathBuf,
    fonts: OnceLock<FontLoader>,
    song: Mutex<Option<(NowPlaying, Instant)>>,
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
                song: Mutex::new(None),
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
        *lock(&self.shared.song) = song.map(|song| (song, Instant::now()));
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

/// Every value behind these locks is replaced whole, so a poisoned lock still holds usable data.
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
    if let "/card" | "/vinyl" | "/bar" | "/preview/card" | "/preview/vinyl" | "/preview/bar" =
        request.path
    {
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
            let state = OverlayState::at(lock(&shared.song).as_ref(), now);
            match serde_json::to_vec(&state) {
                Ok(body) => Response::ok("application/json", body),
                Err(_) => Response::text(404, "No state"),
            }
        }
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
                || Response::text(404, "Not found. Use /card, /vinyl, or /bar"),
                |bytes| Response::ok("image/jpeg", bytes).cached(),
            ),
    }
}

/// Reads the cover of the song being shown. Any other name is refused, so a request cannot list
/// the library or reach other files.
fn read_current_cover(shared: &Shared, requested_hash: &str) -> Option<Vec<u8>> {
    let is_current = lock(&shared.song)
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

/// Picks the overlay accent: the user's own color, or the cover's color lightened so it stays
/// readable on the dark panel.
pub fn overlay_accent(custom_hex: &str, cover_argb: Option<u32>, fallback_hex: &str) -> String {
    if !custom_hex.is_empty() {
        return custom_hex.to_owned();
    }
    let base = cover_argb
        .map(|argb| argb & 0x00FF_FFFF)
        .or_else(|| u32::from_str_radix(fallback_hex.trim_start_matches('#'), 16).ok())
        .unwrap_or(0x0082_7C8C);
    let mix = |shift: u32, light: u32| {
        let channel = (base >> shift) & 0xFF;
        (channel * 46 + light * 54) / 100
    };
    format!(
        "#{:02x}{:02x}{:02x}",
        mix(16, 0xF8),
        mix(8, 0xF7),
        mix(0, 0xFB)
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const HASH: &str = "039ffc539b0c68c3d2246bb6b3b06e218e35c7d2da50597c9f7ce90b18b85367";

    fn song() -> NowPlaying {
        NowPlaying {
            title: "Back To U \"Live\"".to_owned(),
            artist: "SLANDER & William Black".to_owned(),
            artwork_hash: Some(HASH.to_owned()),
            accent_hex: "#c9b8e0".to_owned(),
            is_playing: true,
            position_ms: 60_000,
            duration_ms: 180_000,
            speed: 1.0,
        }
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
        for path in ["/card", "/vinyl", "/bar", "/preview/card"] {
            let (status, body) = server.get(path);
            assert_eq!(status, 200, "{path}");
            assert!(body.contains("/overlay.js"), "{path}");
        }
        assert_eq!(server.get("/state.json").1, r#"{"visible":false}"#);

        server.overlay.show(Some(song()));
        let (status, body) = server.get("/state.json");
        let state: serde_json::Value = serde_json::from_str(&body).expect("valid JSON");
        assert_eq!(status, 200);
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
            let (status, body) = server.send("/state.json", request_host, headers);
            assert_eq!(status, 403, "{request_host} {headers}");
            assert!(!body.contains("SLANDER"));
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
        let position_after = |song: NowPlaying, elapsed_ms: u64| match OverlayState::at(
            Some(&(song, start)),
            start + Duration::from_millis(elapsed_ms),
        ) {
            OverlayState::Shown { position_ms, .. } => position_ms,
            OverlayState::Hidden { .. } => panic!("song should be shown"),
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
    fn overlay_accent_prefers_the_custom_color_then_the_cover() {
        assert_eq!(
            overlay_accent("#ff8800", Some(0xFF00_0000), "#827c8c"),
            "#ff8800"
        );
        assert_eq!(overlay_accent("", Some(0xFF00_0000), "#827c8c"), "#858587");
        assert_eq!(overlay_accent("", None, "#ffffff"), "#fbfafc");
    }
}
