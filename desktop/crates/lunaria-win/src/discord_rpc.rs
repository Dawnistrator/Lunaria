//! Zero-network local Discord Rich Presence client over Windows Named Pipes (`\\.\pipe\discord-ipc-0..9`).

use std::fmt;
use std::io::{self, Read, Write};
use std::net::IpAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicU8, Ordering};
use std::thread::{self, JoinHandle};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crossbeam_channel::{Receiver, RecvTimeoutError, Sender, unbounded};
use serde_json::{Value, json};

const DISCORD_OP_HANDSHAKE: u32 = 0;
const DISCORD_OP_FRAME: u32 = 1;
const DISCORD_OP_CLOSE: u32 = 2;
const DISCORD_OP_PING: u32 = 3;
const DISCORD_OP_PONG: u32 = 4;

const MAX_IPC_FRAME_BYTES: usize = 65_536;
const RETRY_INTERVAL: Duration = Duration::from_secs(5);

/// Built-in public Standard application ID from Discord Developer Portal.
pub const DEFAULT_DISCORD_CLIENT_ID: &str = "1575841247564791828";

/// Per-edition application identity and asset key used for the built-in artwork.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DiscordRpcDefaults {
    /// Discord Application ID used when no custom ID or environment override is set.
    pub client_id: &'static str,
    /// Image key uploaded to this application in Discord Developer Portal.
    pub large_image_asset_key: &'static str,
    /// Optional small image key uploaded to this application.
    pub small_image_asset_key: Option<&'static str>,
}

/// Standard edition Discord application defaults.
pub const STANDARD_DISCORD_RPC_DEFAULTS: DiscordRpcDefaults = DiscordRpcDefaults {
    client_id: DEFAULT_DISCORD_CLIENT_ID,
    large_image_asset_key: "lunaria_mascot_listening",
    small_image_asset_key: Some("play"),
};

/// Eclipse edition Discord application defaults.
pub const ECLIPSE_DISCORD_RPC_DEFAULTS: DiscordRpcDefaults = DiscordRpcDefaults {
    client_id: "1582411112895217837",
    large_image_asset_key: "lunaria_mascot_listening",
    small_image_asset_key: None,
};

/// Playback telemetry snapshot forwarded to Discord Rich Presence.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct DiscordActivitySnapshot {
    /// Whether any track is loaded.
    pub has_track: bool,
    /// Whether playback is actively running.
    pub is_playing: bool,
    /// Current track title.
    pub title: String,
    /// Current track artist.
    pub artist: String,
    /// Current track album.
    pub album: String,
    /// Optional externally hosted HTTPS image URL for Discord's large activity asset.
    pub large_image_url: String,
    /// Technical audio summary (e.g. `FLAC • 24-bit / 96 kHz`).
    pub quality_badge: String,
    /// Active WASAPI output mode label (`DSP 32-bit Float` / `Purist Bit-Perfect`).
    pub output_mode_label: String,
    /// Current playback position in milliseconds.
    pub position_ms: u64,
    /// Total duration in milliseconds.
    pub duration_ms: u64,
}

/// Live local IPC status for Discord Rich Presence shown in Settings.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum DiscordRpcStatus {
    /// Integration disabled by user preference.
    Disabled = 0,
    /// Enabled, but no numeric Discord Application Client ID is configured.
    MissingClientId = 1,
    /// Enabled and waiting for Discord Desktop IPC pipe (`discord-ipc-0..9`).
    WaitingForDiscord = 2,
    /// Connected to local Discord Desktop IPC pipe.
    Connected = 3,
    /// Discord rejected the latest Rich Presence command.
    ActivityRejected = 4,
    /// Discord accepted the activity but did not return image data.
    ActivityAcceptedImageUnreported = 5,
    /// Discord returned a non-empty large image for the activity.
    LargeImageResolved = 6,
    /// Discord returned an assets object without a usable large image.
    LargeImageMissing = 7,
}

impl DiscordRpcStatus {
    /// Human-readable status string for Settings UI.
    #[must_use]
    pub const fn label(self) -> &'static str {
        match self {
            Self::Disabled => "Discord RPC: Off",
            Self::MissingClientId => "Discord: Set Client ID",
            Self::WaitingForDiscord => "Discord: Waiting for app",
            Self::Connected => "Discord: Connected",
            Self::ActivityRejected => "Discord: Activity rejected",
            Self::ActivityAcceptedImageUnreported => "Discord: Accepted; image unreported",
            Self::LargeImageResolved => "Discord: Large image resolved",
            Self::LargeImageMissing => "Discord: ACK has no large image",
        }
    }

    const fn from_u8(raw: u8) -> Self {
        match raw {
            1 => Self::MissingClientId,
            2 => Self::WaitingForDiscord,
            3 => Self::Connected,
            4 => Self::ActivityRejected,
            5 => Self::ActivityAcceptedImageUnreported,
            6 => Self::LargeImageResolved,
            7 => Self::LargeImageMissing,
            _ => Self::Disabled,
        }
    }
}

enum RpcCommand {
    Configure { enabled: bool, client_id: String },
    UpdateActivity(DiscordActivitySnapshot),
    Shutdown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RpcLargeImageResult {
    Resolved,
    Missing,
    NotReported,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RpcFrameResult {
    Accepted { large_image: RpcLargeImageResult },
    Rejected { code: Option<i64> },
}

fn classify_rpc_frame(reply: &Value) -> RpcFrameResult {
    if reply.get("evt").and_then(Value::as_str) == Some("ERROR") {
        return RpcFrameResult::Rejected {
            code: reply.pointer("/data/code").and_then(Value::as_i64),
        };
    }

    let large_image = reply
        .get("data")
        .and_then(|data| {
            data.pointer("/activity/assets")
                .or_else(|| data.get("assets"))
        })
        .map_or(RpcLargeImageResult::NotReported, |assets| {
            match assets.get("large_image") {
                Some(Value::String(image)) if !image.trim().is_empty() => {
                    RpcLargeImageResult::Resolved
                }
                _ => RpcLargeImageResult::Missing,
            }
        });

    RpcFrameResult::Accepted { large_image }
}

fn matches_rpc_response(request: &Value, reply: &Value) -> bool {
    if let Some(nonce) = request.get("nonce").and_then(Value::as_str) {
        let same_nonce = reply.get("nonce").and_then(Value::as_str) == Some(nonce);
        let same_command = reply.get("cmd") == request.get("cmd");
        same_nonce && (same_command || reply.get("evt").and_then(Value::as_str) == Some("ERROR"))
    } else {
        matches!(
            reply.get("evt").and_then(Value::as_str),
            Some("READY" | "ERROR")
        )
    }
}

fn status_for_rpc_frame(result: RpcFrameResult, image_expected: bool) -> DiscordRpcStatus {
    match result {
        RpcFrameResult::Rejected { .. } => DiscordRpcStatus::ActivityRejected,
        RpcFrameResult::Accepted { .. } if !image_expected => DiscordRpcStatus::Connected,
        RpcFrameResult::Accepted {
            large_image: RpcLargeImageResult::Resolved,
        } => DiscordRpcStatus::LargeImageResolved,
        RpcFrameResult::Accepted {
            large_image: RpcLargeImageResult::Missing,
        } => DiscordRpcStatus::LargeImageMissing,
        RpcFrameResult::Accepted {
            large_image: RpcLargeImageResult::NotReported,
        } => DiscordRpcStatus::ActivityAcceptedImageUnreported,
    }
}

/// Non-blocking background host maintaining an optional local Discord IPC connection.
pub struct DiscordRpcHost {
    tx: Sender<RpcCommand>,
    status: Arc<AtomicU8>,
    worker: Option<JoinHandle<()>>,
}

impl fmt::Debug for DiscordRpcHost {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("DiscordRpcHost")
            .field("status", &self.status())
            .finish_non_exhaustive()
    }
}

impl DiscordRpcHost {
    /// Spawns the Standard Discord IPC worker in idle/disabled state (`0%` CPU).
    #[must_use]
    pub fn new() -> Self {
        Self::with_defaults(STANDARD_DISCORD_RPC_DEFAULTS)
    }

    /// Spawns a Discord IPC worker with application-scoped ID and image defaults.
    #[must_use]
    pub fn with_defaults(defaults: DiscordRpcDefaults) -> Self {
        let (tx, rx) = unbounded::<RpcCommand>();
        let status = Arc::new(AtomicU8::new(DiscordRpcStatus::Disabled as u8));
        let status_bg = Arc::clone(&status);

        let worker = thread::Builder::new()
            .name("lunaria-discord-rpc".to_owned())
            .spawn(move || run_rpc_worker(&rx, &status_bg, defaults))
            .ok();

        Self { tx, status, worker }
    }

    /// Updates enablement flag and Discord Application Client ID.
    pub fn configure(&self, enabled: bool, client_id: String) {
        let _ = self.tx.send(RpcCommand::Configure { enabled, client_id });
    }

    /// Publishes latest playback state to Discord (or clears presence when paused/stopped).
    pub fn update_activity(&self, snapshot: DiscordActivitySnapshot) {
        let _ = self.tx.send(RpcCommand::UpdateActivity(snapshot));
    }

    /// Reads the current lock-free connection status.
    #[must_use]
    pub fn status(&self) -> DiscordRpcStatus {
        DiscordRpcStatus::from_u8(self.status.load(Ordering::Acquire))
    }
}

impl Default for DiscordRpcHost {
    fn default() -> Self {
        Self::new()
    }
}

impl Drop for DiscordRpcHost {
    fn drop(&mut self) {
        let _ = self.tx.send(RpcCommand::Shutdown);
        if let Some(handle) = self.worker.take() {
            let _ = handle.join();
        }
    }
}

/// Resolves a valid numeric Discord Application Client ID from explicit config, env override,
/// or Lunaria's built-in Application ID (`DEFAULT_DISCORD_CLIENT_ID`).
#[must_use]
pub fn resolve_discord_client_id(configured: &str, env_fallback: Option<&str>) -> Option<String> {
    resolve_discord_client_id_with_default(
        configured,
        env_fallback,
        STANDARD_DISCORD_RPC_DEFAULTS.client_id,
    )
}

fn resolve_discord_client_id_with_default(
    configured: &str,
    env_fallback: Option<&str>,
    default_client_id: &str,
) -> Option<String> {
    let pick = |raw: &str| -> Option<String> {
        let trimmed = raw.trim();
        if !trimmed.is_empty() && trimmed.bytes().all(|b| b.is_ascii_digit()) {
            Some(trimmed.to_owned())
        } else {
            None
        }
    };
    pick(configured)
        .or_else(|| env_fallback.and_then(pick))
        .or_else(|| pick(default_client_id))
}

/// Checks that a user-provided image is a public, direct HTTPS image URL.
///
/// This validates URL shape only. Lunaria never opens or fetches user-provided URLs.
pub fn validate_discord_image_url(value: &str) -> Result<(), &'static str> {
    if value.trim().is_empty() {
        return Ok(());
    }

    let value = value.trim();
    let Some((scheme, remainder)) = value.split_once("://") else {
        return Err("Use an HTTPS image URL.");
    };
    if !scheme.eq_ignore_ascii_case("https") {
        return Err("Use an HTTPS image URL.");
    }
    if value.chars().any(char::is_whitespace) || remainder.contains('#') {
        return Err("Remove spaces and fragments from the image URL.");
    }

    let authority_end = remainder.find(['/', '?']).unwrap_or(remainder.len());
    let authority = &remainder[..authority_end];
    if authority.is_empty() || authority.contains('@') || authority.contains(['[', ']']) {
        return Err("Use a public hostname without sign-in credentials or an IP address.");
    }

    let (hostname, port) = match authority.rsplit_once(':') {
        Some((host, port)) => (host, Some(port)),
        None => (authority, None),
    };
    if port.is_some_and(|port| port != "443")
        || hostname.parse::<IpAddr>().is_ok()
        || !is_public_dns_hostname(hostname)
    {
        return Err("Use a public hostname; local, private, and IP addresses are not supported.");
    }

    let path = remainder[authority_end..]
        .split('?')
        .next()
        .unwrap_or_default();
    if is_known_share_page(hostname, path) {
        return Err("Use the image host's direct URL; share and preview pages are not supported.");
    }
    if !has_direct_image_extension(path) {
        return Err(
            "Use a direct image URL ending in .gif, .png, .jpg, .jpeg, or .webp. Share pages are not supported.",
        );
    }

    Ok(())
}

/// Checks a saved custom Discord Application ID before it reaches RPC configuration.
pub fn validate_discord_client_id(value: &str) -> Result<(), &'static str> {
    let value = value.trim();
    if value.is_empty() {
        return Ok(());
    }
    if value.len() > 20
        || !value.bytes().all(|byte| byte.is_ascii_digit())
        || value.parse::<u64>().is_err()
        || value.bytes().all(|byte| byte == b'0')
    {
        return Err("Use a non-zero numeric Discord Application ID of at most 20 digits.");
    }
    Ok(())
}

fn is_public_dns_hostname(hostname: &str) -> bool {
    let host = hostname.to_ascii_lowercase();
    if host.len() > 253
        || !host.contains('.')
        || [
            ".localhost",
            ".local",
            ".lan",
            ".internal",
            ".home",
            ".home.arpa",
            ".test",
            ".example",
            ".invalid",
            ".onion",
        ]
        .iter()
        .any(|suffix| host == suffix.trim_start_matches('.') || host.ends_with(suffix))
    {
        return false;
    }

    let mut labels = host.split('.').peekable();
    let valid_labels = labels.clone().all(|label| {
        !label.is_empty()
            && label.len() <= 63
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
    });
    let tld = labels.next_back().unwrap_or_default();
    valid_labels
        && (tld.len() >= 2 && tld.bytes().all(|byte| byte.is_ascii_lowercase())
            || tld.starts_with("xn--") && tld.len() > 4)
}

fn has_direct_image_extension(path: &str) -> bool {
    let path = path.to_ascii_lowercase();
    [".gif", ".png", ".jpg", ".jpeg", ".webp"]
        .iter()
        .any(|extension| path.ends_with(extension))
}

fn is_known_share_page(hostname: &str, path: &str) -> bool {
    let hostname = hostname.to_ascii_lowercase();
    let is_subdomain_of = |domain: &str| {
        hostname == domain
            || hostname
                .strip_suffix(domain)
                .is_some_and(|prefix| prefix.ends_with('.'))
    };
    let known_share_host = is_subdomain_of("github.com")
        || is_subdomain_of("dropbox.com")
        || matches!(
            hostname.as_str(),
            "drive.google.com" | "docs.google.com" | "photos.google.com"
        )
        || is_subdomain_of("imgur.com") && hostname != "i.imgur.com"
        || (is_subdomain_of("giphy.com") || is_subdomain_of("tenor.com"))
            && !is_gif_media_host(&hostname);
    known_share_host
        || path.split('/').any(|part| {
            matches!(
                part.to_ascii_lowercase().as_str(),
                "share" | "shared" | "view" | "viewer" | "embed" | "blob" | "album" | "albums"
            )
        })
}

/// Giphy and Tenor serve image files from `i.`, `c.`, `media.`, and numbered `mediaN.` hosts.
fn is_gif_media_host(hostname: &str) -> bool {
    let label = match hostname.split_once('.') {
        Some((label, "giphy.com" | "tenor.com")) => label,
        _ => return false,
    };
    matches!(label, "i" | "c")
        || label
            .strip_prefix("media")
            .is_some_and(|number| number.bytes().all(|byte| byte.is_ascii_digit()))
}

/// Cover Art Archive front-cover URLs have no file extension, so the general rules reject them.
fn is_cover_art_archive_url(value: &str) -> bool {
    value
        .strip_prefix("https://coverartarchive.org/release-group/")
        .and_then(|path| path.strip_suffix("/front-500"))
        .is_some_and(|id| {
            id.len() == 36
                && id
                    .bytes()
                    .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
        })
}

// Discord attachment CDN URLs can omit their expiring signature query in API fields.
fn canonicalize_signed_discord_attachment_url(value: &str) -> Option<String> {
    let value = value.trim();
    let (scheme, remainder) = value.split_once("://")?;
    if !scheme.eq_ignore_ascii_case("https") {
        return None;
    }

    let authority_end = remainder.find(['/', '?']).unwrap_or(remainder.len());
    let authority = &remainder[..authority_end];
    if !authority.eq_ignore_ascii_case("cdn.discordapp.com")
        && !authority.eq_ignore_ascii_case("cdn.discordapp.com:443")
    {
        return None;
    }

    let path_and_query = &remainder[authority_end..];
    let (path, query) = path_and_query.split_once('?')?;
    if !path.to_ascii_lowercase().starts_with("/attachments/") {
        return None;
    }

    let has_query_key = |wanted: &str| {
        query.split('&').any(|part| {
            part.split_once('=')
                .map_or(part, |(key, _)| key)
                .eq_ignore_ascii_case(wanted)
        })
    };
    if !["ex", "is", "hm"].iter().all(|key| has_query_key(key)) {
        return None;
    }

    let canonical_end = scheme.len() + 3 + authority_end + path.len();
    Some(value[..canonical_end].to_owned())
}

/// Clamps a Discord presence text field into Discord's required `2..=max_chars` range.
#[must_use]
pub fn clamp_discord_str(input: &str, fallback: &str, max_chars: usize) -> String {
    let trimmed = input.trim();
    let source = if trimmed.is_empty() {
        fallback
    } else {
        trimmed
    };
    let mut out = if source.chars().count() > max_chars {
        source.chars().take(max_chars).collect::<String>()
    } else {
        source.to_owned()
    };
    if out.chars().count() < 2 {
        out.push(' ');
        if out.chars().count() < 2 {
            out.push(' ');
        }
    }
    out
}

/// Builds the Discord IPC v1 handshake payload.
#[must_use]
pub fn build_handshake_payload(client_id: &str) -> Value {
    json!({
        "v": 1,
        "client_id": client_id,
    })
}

/// Builds a `SET_ACTIVITY` RPC command payload (Listening `type: 2` when playing, `null` otherwise).
#[must_use]
pub fn build_set_activity_payload(
    pid: u32,
    nonce: &str,
    snap: &DiscordActivitySnapshot,
    now_epoch_secs: u64,
) -> Value {
    build_set_activity_payload_for_app(
        pid,
        nonce,
        snap,
        now_epoch_secs,
        STANDARD_DISCORD_RPC_DEFAULTS,
        STANDARD_DISCORD_RPC_DEFAULTS.client_id,
    )
}

/// Builds an activity payload with the app asset only when the active ID matches its owner.
#[must_use]
pub fn build_set_activity_payload_for_app(
    pid: u32,
    nonce: &str,
    snap: &DiscordActivitySnapshot,
    now_epoch_secs: u64,
    defaults: DiscordRpcDefaults,
    active_client_id: &str,
) -> Value {
    if !snap.has_track || !snap.is_playing {
        return json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": pid,
                "activity": Value::Null,
            },
            "nonce": nonce,
        });
    }

    let details = clamp_discord_str(&snap.title, "Playing Local Audio", 128);
    let state = clamp_discord_str(&snap.artist, "Lunaria", 128);

    let pos_secs = snap.position_ms / 1_000;
    let dur_secs = snap.duration_ms / 1_000;
    let start_epoch = now_epoch_secs.saturating_sub(pos_secs);
    let timestamps = if dur_secs > 0 {
        let end_epoch = start_epoch.saturating_add(dur_secs);
        json!({
            "start": start_epoch,
            "end": end_epoch,
        })
    } else {
        json!({
            "start": start_epoch,
        })
    };

    let large_text = clamp_discord_str(&snap.quality_badge, "Lunaria Audio", 128);
    let small_text = clamp_discord_str(&snap.output_mode_label, "Lunaria Desktop", 128);
    let configured_large_image = snap.large_image_url.trim();
    let large_image = if !configured_large_image.is_empty()
        && (validate_discord_image_url(configured_large_image).is_ok()
            || is_cover_art_archive_url(configured_large_image))
    {
        Some(
            canonicalize_signed_discord_attachment_url(configured_large_image)
                .unwrap_or_else(|| configured_large_image.to_owned()),
        )
    } else if active_client_id == defaults.client_id {
        Some(defaults.large_image_asset_key.to_owned())
    } else {
        None
    };

    let mut assets = json!({
        "large_text": large_text,
        "small_text": small_text,
    });
    if let Some(large_image) = large_image {
        assets["large_image"] = json!(large_image);
    }
    if active_client_id == defaults.client_id
        && let Some(small_image_asset_key) = defaults.small_image_asset_key
    {
        assets["small_image"] = json!(small_image_asset_key);
    }

    json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": pid,
            "activity": {
                "type": 2,
                "details": details,
                "state": state,
                "timestamps": timestamps,
                "assets": assets,
            }
        },
        "nonce": nonce,
    })
}

fn activity_has_large_image(
    snap: &DiscordActivitySnapshot,
    defaults: DiscordRpcDefaults,
    active_client_id: &str,
) -> bool {
    let configured_image = snap.large_image_url.trim();
    (!configured_image.is_empty()
        && (validate_discord_image_url(configured_image).is_ok()
            || is_cover_art_archive_url(configured_image)))
        || active_client_id == defaults.client_id
}

/// Encodes a Discord IPC frame (`[opcode: u32 LE][length: u32 LE][UTF-8 JSON]`).
pub fn encode_ipc_frame(opcode: u32, payload: &Value) -> Result<Vec<u8>, serde_json::Error> {
    let body = serde_json::to_vec(payload)?;
    let len_u32 = u32::try_from(body.len()).unwrap_or(u32::MAX);
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&len_u32.to_le_bytes());
    frame.extend_from_slice(&body);
    Ok(frame)
}

/// Decodes one complete Discord IPC frame from a byte slice, returning `(opcode, json, consumed_bytes)`.
#[must_use]
pub fn decode_ipc_frame(bytes: &[u8]) -> Option<(u32, Value, usize)> {
    if bytes.len() < 8 {
        return None;
    }
    let opcode = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    let len = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    if len > MAX_IPC_FRAME_BYTES || bytes.len() < 8 + len {
        return None;
    }
    let payload: Value = serde_json::from_slice(&bytes[8..8 + len]).ok()?;
    Some((opcode, payload, 8 + len))
}

fn read_ipc_frame<R: Read>(reader: &mut R) -> io::Result<(u32, Value)> {
    let mut header = [0_u8; 8];
    reader.read_exact(&mut header)?;
    let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if len > MAX_IPC_FRAME_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Discord IPC frame exceeded size limit",
        ));
    }
    let mut body = vec![0_u8; len];
    reader.read_exact(&mut body)?;
    let val: Value = serde_json::from_slice(&body)
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
    Ok((opcode, val))
}

fn send_ipc_frame<RW: Read + Write>(
    stream: &mut RW,
    opcode: u32,
    payload: &Value,
) -> io::Result<RpcFrameResult> {
    let frame = encode_ipc_frame(opcode, payload)
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
    stream.write_all(&frame)?;
    stream.flush()?;

    // Drain synchronous response / ping frames produced by Discord Desktop's IPC server.
    for _ in 0..4 {
        let (reply_op, reply) = read_ipc_frame(stream)?;
        match reply_op {
            DISCORD_OP_FRAME if matches_rpc_response(payload, &reply) => {
                return Ok(classify_rpc_frame(&reply));
            }
            DISCORD_OP_FRAME => {}
            DISCORD_OP_PING => {
                let pong = encode_ipc_frame(DISCORD_OP_PONG, &json!({}))
                    .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
                stream.write_all(&pong)?;
                stream.flush()?;
            }
            DISCORD_OP_CLOSE => {
                return Err(io::Error::new(
                    io::ErrorKind::BrokenPipe,
                    "Discord IPC closed connection",
                ));
            }
            _ => {}
        }
    }
    Err(io::Error::new(
        io::ErrorKind::InvalidData,
        "Discord IPC did not return a matching command response",
    ))
}

fn now_epoch_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

#[cfg(windows)]
fn connect_discord_pipe(client_id: &str) -> io::Result<std::fs::File> {
    use std::fs::OpenOptions;

    let mut last_err = io::Error::new(io::ErrorKind::NotFound, "Discord IPC pipe not available");
    for slot in 0..=9 {
        let pipe_path = format!(r"\\.\pipe\discord-ipc-{slot}");
        match OpenOptions::new().read(true).write(true).open(&pipe_path) {
            Ok(mut pipe) => {
                match send_ipc_frame(
                    &mut pipe,
                    DISCORD_OP_HANDSHAKE,
                    &build_handshake_payload(client_id),
                ) {
                    Ok(RpcFrameResult::Accepted { .. }) => return Ok(pipe),
                    Ok(RpcFrameResult::Rejected { code }) => {
                        last_err = io::Error::new(
                            io::ErrorKind::InvalidData,
                            format!("Discord IPC handshake rejected (code {code:?})"),
                        );
                    }
                    Err(err) => last_err = err,
                }
            }
            Err(err) => {
                last_err = err;
            }
        }
    }
    Err(last_err)
}

#[cfg(not(windows))]
fn connect_discord_pipe(_client_id: &str) -> io::Result<std::fs::File> {
    Err(io::Error::new(
        io::ErrorKind::Unsupported,
        "Discord IPC named pipes are Windows-only",
    ))
}

fn clear_activity_before_close(
    pipe_opt: &mut Option<std::fs::File>,
    nonce_seq: &mut u64,
    pid: u32,
) {
    if let Some(mut pipe) = pipe_opt.take() {
        *nonce_seq = nonce_seq.saturating_add(1);
        let clear = build_set_activity_payload(
            pid,
            &format!("lunaria-clear-{nonce_seq}"),
            &DiscordActivitySnapshot::default(),
            0,
        );
        let _ = send_ipc_frame(&mut pipe, DISCORD_OP_FRAME, &clear);
    }
}

fn run_rpc_worker(rx: &Receiver<RpcCommand>, status_out: &AtomicU8, defaults: DiscordRpcDefaults) {
    let mut enabled = false;
    let mut configured_id = String::new();
    let mut latest_snapshot = DiscordActivitySnapshot::default();
    let mut dirty = false;
    let mut pipe: Option<std::fs::File> = None;
    let mut nonce_seq: u64 = 0;
    let pid = std::process::id();

    loop {
        let env_id = std::env::var("LUNARIA_DISCORD_CLIENT_ID").ok();
        let active_client_id = if enabled {
            resolve_discord_client_id_with_default(
                &configured_id,
                env_id.as_deref(),
                defaults.client_id,
            )
        } else {
            None
        };

        if !enabled {
            clear_activity_before_close(&mut pipe, &mut nonce_seq, pid);
            status_out.store(DiscordRpcStatus::Disabled as u8, Ordering::Release);
            dirty = false;
        } else if active_client_id.is_none() {
            clear_activity_before_close(&mut pipe, &mut nonce_seq, pid);
            status_out.store(DiscordRpcStatus::MissingClientId as u8, Ordering::Release);
            dirty = false;
        } else if let Some(client_id) = active_client_id.as_deref() {
            if pipe.is_none() {
                match connect_discord_pipe(client_id) {
                    Ok(opened) => {
                        pipe = Some(opened);
                        status_out.store(DiscordRpcStatus::Connected as u8, Ordering::Release);
                        dirty = true;
                        tracing::info!("connected to local Discord Desktop IPC pipe");
                    }
                    Err(_) => {
                        status_out
                            .store(DiscordRpcStatus::WaitingForDiscord as u8, Ordering::Release);
                    }
                }
            }

            if dirty && let Some(stream) = pipe.as_mut() {
                nonce_seq = nonce_seq.saturating_add(1);
                let payload = build_set_activity_payload_for_app(
                    pid,
                    &format!("lunaria-{nonce_seq}"),
                    &latest_snapshot,
                    now_epoch_secs(),
                    defaults,
                    client_id,
                );
                match send_ipc_frame(stream, DISCORD_OP_FRAME, &payload) {
                    Ok(result) => {
                        if let RpcFrameResult::Rejected { code } = result
                            && status_out.load(Ordering::Acquire)
                                != DiscordRpcStatus::ActivityRejected as u8
                        {
                            tracing::warn!(error_code = ?code, "Discord rejected Rich Presence update");
                        }
                        let status = status_for_rpc_frame(
                            result,
                            latest_snapshot.has_track
                                && latest_snapshot.is_playing
                                && activity_has_large_image(&latest_snapshot, defaults, client_id),
                        );
                        status_out.store(status as u8, Ordering::Release);
                        dirty = false;
                    }
                    Err(err) => {
                        tracing::debug!(error = %err, "Discord IPC write failed; reconnecting");
                        pipe = None;
                        status_out
                            .store(DiscordRpcStatus::WaitingForDiscord as u8, Ordering::Release);
                    }
                }
            }
        }

        let next_cmd = if enabled && active_client_id.is_some() && pipe.is_none() {
            match rx.recv_timeout(RETRY_INTERVAL) {
                Ok(cmd) => Some(cmd),
                Err(RecvTimeoutError::Timeout) => None,
                Err(RecvTimeoutError::Disconnected) => break,
            }
        } else {
            match rx.recv() {
                Ok(cmd) => Some(cmd),
                Err(_) => break,
            }
        };

        if let Some(mut cmd) = next_cmd {
            let mut should_shutdown = false;
            loop {
                match cmd {
                    RpcCommand::Configure {
                        enabled: next_en,
                        client_id: next_id,
                    } => {
                        let id_changed = next_id.trim() != configured_id.trim();
                        if !next_en || id_changed {
                            clear_activity_before_close(&mut pipe, &mut nonce_seq, pid);
                        }
                        enabled = next_en;
                        configured_id = next_id;
                        dirty = true;
                    }
                    RpcCommand::UpdateActivity(snap) => {
                        latest_snapshot = snap;
                        dirty = true;
                    }
                    RpcCommand::Shutdown => {
                        should_shutdown = true;
                        break;
                    }
                }
                match rx.try_recv() {
                    Ok(queued) => cmd = queued,
                    Err(_) => break,
                }
            }
            if should_shutdown {
                break;
            }
        }
    }

    clear_activity_before_close(&mut pipe, &mut nonce_seq, pid);
    status_out.store(DiscordRpcStatus::Disabled as u8, Ordering::Release);
}

#[cfg(test)]
#[expect(
    clippy::expect_used,
    reason = "a failed expectation should fail the test"
)]
mod tests {
    use std::io::Cursor;

    use super::*;

    struct MockIpcStream {
        reply: Cursor<Vec<u8>>,
        sent: Vec<u8>,
    }

    impl MockIpcStream {
        fn replying_with(payload: &Value) -> Self {
            Self {
                reply: Cursor::new(
                    encode_ipc_frame(DISCORD_OP_FRAME, payload)
                        .expect("encode mock Discord response"),
                ),
                sent: Vec::new(),
            }
        }
    }

    impl Read for MockIpcStream {
        fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
            self.reply.read(buffer)
        }
    }

    impl Write for MockIpcStream {
        fn write(&mut self, buffer: &[u8]) -> io::Result<usize> {
            self.sent.extend_from_slice(buffer);
            Ok(buffer.len())
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    #[test]
    fn standard_and_eclipse_defaults_send_scoped_ids_and_asset_keys_over_fake_ipc() {
        let defaults = [STANDARD_DISCORD_RPC_DEFAULTS, ECLIPSE_DISCORD_RPC_DEFAULTS];
        assert_ne!(defaults[0].client_id, defaults[1].client_id);
        assert_eq!(
            resolve_discord_client_id_with_default("", None, defaults[0].client_id),
            Some(defaults[0].client_id.to_owned())
        );
        assert_eq!(
            resolve_discord_client_id_with_default("", None, defaults[1].client_id),
            Some(defaults[1].client_id.to_owned())
        );
        assert_eq!(
            resolve_discord_client_id_with_default(
                "123456789012345678",
                Some("987654321098765432"),
                defaults[1].client_id,
            ),
            Some("123456789012345678".to_owned())
        );

        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            title: "Listening".to_owned(),
            artist: "Lunaria".to_owned(),
            ..DiscordActivitySnapshot::default()
        };

        for app in defaults {
            let handshake = build_handshake_payload(app.client_id);
            let mut handshake_stream = MockIpcStream::replying_with(&json!({"evt": "READY"}));
            assert_eq!(
                send_ipc_frame(&mut handshake_stream, DISCORD_OP_HANDSHAKE, &handshake)
                    .expect("send fake handshake"),
                RpcFrameResult::Accepted {
                    large_image: RpcLargeImageResult::NotReported,
                }
            );
            let (opcode, sent_handshake, consumed) =
                decode_ipc_frame(&handshake_stream.sent).expect("decode fake handshake");
            assert_eq!(opcode, DISCORD_OP_HANDSHAKE);
            assert_eq!(consumed, handshake_stream.sent.len());
            assert_eq!(sent_handshake["client_id"], app.client_id);

            let nonce = format!("activity-{}", app.client_id);
            let activity = build_set_activity_payload_for_app(
                42,
                &nonce,
                &snapshot,
                1_700_000_030,
                app,
                app.client_id,
            );
            let reply = json!({"cmd": "SET_ACTIVITY", "data": {}, "nonce": nonce});
            let mut activity_stream = MockIpcStream::replying_with(&reply);
            assert_eq!(
                send_ipc_frame(&mut activity_stream, DISCORD_OP_FRAME, &activity)
                    .expect("send fake activity"),
                RpcFrameResult::Accepted {
                    large_image: RpcLargeImageResult::NotReported,
                }
            );
            let (opcode, sent_activity, consumed) =
                decode_ipc_frame(&activity_stream.sent).expect("decode fake activity");
            assert_eq!(opcode, DISCORD_OP_FRAME);
            assert_eq!(consumed, activity_stream.sent.len());
            assert_eq!(sent_activity["cmd"], "SET_ACTIVITY");
            assert_eq!(
                sent_activity["args"]["activity"]["assets"]["large_image"],
                app.large_image_asset_key
            );
            match app.small_image_asset_key {
                Some(key) => assert_eq!(
                    sent_activity["args"]["activity"]["assets"]["small_image"],
                    key
                ),
                None => assert!(
                    sent_activity
                        .pointer("/args/activity/assets/small_image")
                        .is_none()
                ),
            }
        }
    }

    #[test]
    fn custom_application_uses_its_own_image_scope_and_keeps_manual_urls() {
        let custom_id = "123456789012345678";
        let defaults = STANDARD_DISCORD_RPC_DEFAULTS;
        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            ..DiscordActivitySnapshot::default()
        };

        let default_image = build_set_activity_payload_for_app(
            42,
            "custom-default",
            &snapshot,
            1_700_000_030,
            defaults,
            custom_id,
        );
        assert!(
            default_image
                .pointer("/args/activity/assets/large_image")
                .is_none()
        );
        assert!(
            default_image
                .pointer("/args/activity/assets/small_image")
                .is_none()
        );

        let manual_url = "https://cdn.example.org/custom-art.png";
        let builtin_snapshot = DiscordActivitySnapshot {
            large_image_url: manual_url.to_owned(),
            ..snapshot.clone()
        };
        let builtin_image = build_set_activity_payload_for_app(
            42,
            "builtin-url",
            &builtin_snapshot,
            1_700_000_030,
            defaults,
            defaults.client_id,
        );
        assert_eq!(
            builtin_image["args"]["activity"]["assets"]["large_image"],
            manual_url
        );

        let custom_snapshot = DiscordActivitySnapshot {
            large_image_url: manual_url.to_owned(),
            ..snapshot
        };
        let manual_image = build_set_activity_payload_for_app(
            42,
            "custom-url",
            &custom_snapshot,
            1_700_000_030,
            defaults,
            custom_id,
        );
        let reply = json!({"cmd": "SET_ACTIVITY", "data": {}, "nonce": "custom-url"});
        let mut stream = MockIpcStream::replying_with(&reply);
        assert_eq!(
            send_ipc_frame(&mut stream, DISCORD_OP_FRAME, &manual_image)
                .expect("send custom image over fake IPC"),
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::NotReported,
            }
        );
        let (_, sent_activity, _) =
            decode_ipc_frame(&stream.sent).expect("decode custom image frame");
        assert_eq!(
            sent_activity["args"]["activity"]["assets"]["large_image"],
            manual_url
        );
    }

    #[test]
    fn send_ipc_frame_preserves_external_asset_url_and_checks_response() {
        let gif_url = "https://media.tenor.com/test/animation.gif";
        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            large_image_url: gif_url.to_owned(),
            ..DiscordActivitySnapshot::default()
        };
        let payload = build_set_activity_payload(42, "outgoing", &snapshot, 1_700_000_030);
        let reply = json!({"cmd": "SET_ACTIVITY", "data": {}, "nonce": "outgoing"});
        let mut stream = MockIpcStream::replying_with(&reply);

        assert_eq!(
            send_ipc_frame(&mut stream, DISCORD_OP_FRAME, &payload).expect("send frame"),
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::NotReported,
            }
        );
        assert_eq!(
            status_for_rpc_frame(
                RpcFrameResult::Accepted {
                    large_image: RpcLargeImageResult::NotReported,
                },
                true,
            ),
            DiscordRpcStatus::ActivityAcceptedImageUnreported
        );
        let (opcode, sent, consumed) =
            decode_ipc_frame(&stream.sent).expect("decode sent Discord frame");
        assert_eq!(opcode, DISCORD_OP_FRAME);
        assert_eq!(consumed, stream.sent.len());
        assert_eq!(sent["cmd"], "SET_ACTIVITY");
        assert_eq!(sent["args"]["activity"]["assets"]["large_image"], gif_url);
        assert_eq!(sent["args"]["activity"]["assets"]["small_image"], "play");
    }

    #[test]
    fn signed_discord_attachment_url_uses_canonical_path_in_activity_payload() {
        let signed_url =
            "https://cdn.discordapp.com/attachments/1/2/image.gif?ex=1&is=1&hm=fixture";
        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            large_image_url: signed_url.to_owned(),
            ..DiscordActivitySnapshot::default()
        };
        let payload = build_set_activity_payload(42, "test", &snapshot, 1_700_000_030);
        let image = payload
            .pointer("/args/activity/assets/large_image")
            .and_then(Value::as_str);

        assert!(
            image.is_some_and(
                |image| image == "https://cdn.discordapp.com/attachments/1/2/image.gif"
            ),
            "RPC payload should use the canonical Discord attachment path"
        );

        let query_url = "https://cdn.example.net/image.gif?width=500";
        let query_snapshot = DiscordActivitySnapshot {
            large_image_url: query_url.to_owned(),
            ..snapshot
        };
        let query_payload = build_set_activity_payload(42, "test", &query_snapshot, 1_700_000_030);
        assert!(
            query_payload["args"]["activity"]["assets"]["large_image"] == query_url,
            "unrelated image query parameters must remain unchanged"
        );
    }

    #[test]
    fn direct_public_image_urls_are_accepted_and_share_links_or_private_hosts_are_rejected() {
        for url in [
            "https://cdn.example.org/cover.gif",
            "https://images.example.org/art/front.webp?size=large",
            "https://cdn.example.org/user-rim.gif",
            "https://i.giphy.com/abc123.gif",
            "https://media2.giphy.com/media/abc123/giphy.gif",
            "https://media1.tenor.com/m/abc123/cat.gif",
        ] {
            assert_eq!(validate_discord_image_url(url), Ok(()), "{url}");
        }

        for url in [
            "http://cdn.example.org/cover.gif",
            "https://example.org/share/album-123",
            "https://127.0.0.1/cover.gif",
            "https://nas.local/cover.gif",
            "https://github.com/owner/repo/blob/main/cover.gif",
            "https://giphy.com/gifs/abc123.gif",
            "https://tenor.com/cat.gif",
            "https://mediax.giphy.com/abc123.gif",
            "https://user:secret@cdn.example.org/cover.gif",
        ] {
            assert!(validate_discord_image_url(url).is_err(), "{url}");
        }
    }

    #[test]
    fn cover_art_archive_front_image_reaches_the_activity_payload() {
        let cover_url = "https://coverartarchive.org/release-group/e7306fec-53a8-4e4c-8907-3f65c812a318/front-500";
        let snapshot = DiscordActivitySnapshot {
            has_track: true,
            is_playing: true,
            large_image_url: cover_url.to_owned(),
            ..DiscordActivitySnapshot::default()
        };
        let payload = build_set_activity_payload(42, "test", &snapshot, 1_700_000_030);
        assert_eq!(
            payload["args"]["activity"]["assets"]["large_image"],
            cover_url
        );
    }

    #[test]
    fn blank_or_invalid_activity_image_uses_mascot_asset() {
        for image_url in [
            "",
            "https://example.org/share/page",
            "https://coverartarchive.org/release-group/not-an-id/front-500",
        ] {
            let snapshot = DiscordActivitySnapshot {
                has_track: true,
                is_playing: true,
                large_image_url: image_url.to_owned(),
                ..DiscordActivitySnapshot::default()
            };
            let payload = build_set_activity_payload(42, "test", &snapshot, 1_700_000_030);
            assert_eq!(
                payload["args"]["activity"]["assets"]["large_image"],
                "lunaria_mascot_listening"
            );
            assert_eq!(payload["args"]["activity"]["assets"]["small_image"], "play");
        }
    }

    #[test]
    fn image_url_with_omitted_assets_ack_is_unreported_not_failure() {
        let result = RpcFrameResult::Accepted {
            large_image: RpcLargeImageResult::NotReported,
        };
        assert_eq!(
            status_for_rpc_frame(result, true),
            DiscordRpcStatus::ActivityAcceptedImageUnreported
        );
    }

    #[test]
    fn saved_custom_numeric_application_id_remains_the_rpc_handshake_id() {
        let custom_id = "123456789012345678";
        let resolved = resolve_discord_client_id(custom_id, None).expect("numeric custom ID");
        assert_eq!(build_handshake_payload(&resolved)["client_id"], custom_id);
        assert_eq!(
            resolve_discord_client_id("abc123", None).as_deref(),
            Some(DEFAULT_DISCORD_CLIENT_ID)
        );
        assert!(validate_discord_client_id("abc123").is_err());
        assert!(validate_discord_client_id(custom_id).is_ok());
        assert!(validate_discord_client_id("").is_ok());
        assert!(validate_discord_client_id("000000000000000000").is_err());
        assert!(validate_discord_client_id("123abc").is_err());
    }

    #[test]
    fn successful_rpc_reply_distinguishes_resolved_missing_and_unreported_images() {
        let resolved = classify_rpc_frame(&json!({
            "evt": null,
            "data": {"activity": {"assets": {"large_image": "mp:resolved-image"}}},
        }));
        assert_eq!(
            resolved,
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::Resolved,
            }
        );
        assert_eq!(
            status_for_rpc_frame(resolved, true),
            DiscordRpcStatus::LargeImageResolved
        );

        let missing = classify_rpc_frame(&json!({
            "evt": null,
            "data": {"activity": {"assets": {}}},
        }));
        assert_eq!(
            missing,
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::Missing,
            }
        );
        assert_eq!(
            status_for_rpc_frame(missing, true),
            DiscordRpcStatus::LargeImageMissing
        );

        let unreported = classify_rpc_frame(&json!({"evt": null, "data": null}));
        assert_eq!(
            unreported,
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::NotReported,
            }
        );
        assert_eq!(
            status_for_rpc_frame(unreported, true),
            DiscordRpcStatus::ActivityAcceptedImageUnreported
        );
        assert_eq!(
            status_for_rpc_frame(unreported, false),
            DiscordRpcStatus::Connected
        );
    }

    #[test]
    fn activity_assets_are_only_classified_from_matching_command_replies() {
        let request = json!({"cmd": "SET_ACTIVITY", "nonce": "request-1"});
        let stale_reply = json!({
            "cmd": "SET_ACTIVITY",
            "nonce": "request-0",
            "data": {"activity": {"assets": {}}},
        });
        let matching_reply = json!({
            "cmd": "SET_ACTIVITY",
            "nonce": "request-1",
            "data": {"activity": {"assets": {"large_image": "mp:resolved-image"}}},
        });

        assert!(!matches_rpc_response(&request, &stale_reply));
        assert!(matches_rpc_response(&request, &matching_reply));
        assert_eq!(
            classify_rpc_frame(&matching_reply),
            RpcFrameResult::Accepted {
                large_image: RpcLargeImageResult::Resolved,
            }
        );
    }

    #[test]
    fn send_ipc_frame_surfaces_discord_rpc_error_events() {
        let reply = json!({
            "cmd": "SET_ACTIVITY",
            "data": {"code": 4006, "message": "No client id provided"},
            "evt": "ERROR",
            "nonce": "rejected",
        });
        let mut stream = MockIpcStream::replying_with(&reply);

        assert_eq!(
            send_ipc_frame(
                &mut stream,
                DISCORD_OP_FRAME,
                &json!({"cmd": "SET_ACTIVITY"})
            )
            .expect("receive RPC error response"),
            RpcFrameResult::Rejected { code: Some(4006) }
        );
        assert_eq!(
            DiscordRpcStatus::from_u8(DiscordRpcStatus::ActivityRejected as u8).label(),
            "Discord: Activity rejected"
        );
        assert_eq!(
            status_for_rpc_frame(RpcFrameResult::Rejected { code: Some(4006) }, true),
            DiscordRpcStatus::ActivityRejected
        );
    }
}
