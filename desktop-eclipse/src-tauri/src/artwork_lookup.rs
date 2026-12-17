//! Opt-in album cover lookup for Discord Rich Presence.
//!
//! Sends artist and album names to MusicBrainz, then asks Cover Art Archive whether a cover exists.
//! Discord loads the image itself; no audio, artwork, or file path leaves this PC.

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, Instant};
#[cfg(any(windows, test))]
use std::time::{SystemTime, UNIX_EPOCH};

use crossbeam_channel::{Receiver, Sender, TrySendError, bounded, unbounded};

const MAX_CACHED_ALBUMS: usize = 512;
const MAX_PENDING_LOOKUPS: usize = 4;
const MAX_METADATA_FIELD_CHARS: usize = 160;
const FAILED_LOOKUP_RETRY_COOLDOWN: Duration = Duration::from_secs(60);
#[cfg(any(windows, test))]
const MUSICBRAINZ_INTERVAL: Duration = Duration::from_secs(1);
#[cfg(any(windows, test))]
const MAX_MUSICBRAINZ_ATTEMPTS: usize = 4;
#[cfg(any(windows, test))]
const MAX_MUSICBRAINZ_RETRY_BUDGET: Duration = Duration::from_secs(30);
#[cfg(any(windows, test))]
const MAX_COVER_CANDIDATES: usize = 3;
#[cfg(any(windows, test))]
const COVER_ART_ARCHIVE_HOST: &str = "coverartarchive.org";
/// MusicBrainz requires an application name, version, and contact address.
#[cfg(windows)]
const USER_AGENT: &str = concat!(
    "LunariaEclipse/",
    env!("CARGO_PKG_VERSION"),
    " (https://github.com/Dawnistrator/Lunaria)"
);

type LookupFn =
    dyn FnMut(&str, &str, &AtomicBool, &AtomicU64, u64) -> Result<String, LookupFailure> + Send;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum LookupFailure {
    NoMatch,
    Unavailable,
    UnavailableFor(Duration),
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
enum LookupStatus {
    #[default]
    Idle,
    Searching,
    Found,
    NoMatch,
    Unavailable,
    Disabled,
}

impl LookupStatus {
    fn label(self) -> &'static str {
        match self {
            Self::Idle => "Album cover: needs artist and album tags",
            Self::Searching => "Album cover: searching MusicBrainz",
            Self::Found => "Album cover: found",
            Self::NoMatch => "Album cover: not found; using your default image",
            Self::Unavailable => "Album cover: lookup unavailable; using your default image",
            Self::Disabled => "Album cover: lookup is off",
        }
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum RequestFailure {
    NotFound,
    Retryable(Option<Duration>),
    Permanent,
}

struct LookupRequest {
    identity: String,
    artist: String,
    album: String,
    generation: u64,
}

struct LookupResult {
    identity: String,
    generation: u64,
    result: Result<String, LookupFailure>,
}

/// Non-blocking, opt-in public cover lookup keyed by normalized artist and album names.
pub struct PublicCoverLookup {
    requests: Sender<LookupRequest>,
    results: Receiver<LookupResult>,
    enabled: Arc<AtomicBool>,
    active_generation: Arc<AtomicU64>,
    active_identity: Option<String>,
    generation: u64,
    cache: HashMap<String, String>,
    cache_order: VecDeque<String>,
    failure_retry_after: HashMap<String, (Instant, LookupFailure)>,
    failure_order: VecDeque<String>,
    in_flight: HashSet<String>,
    status: LookupStatus,
}

impl PublicCoverLookup {
    pub fn new() -> Self {
        #[cfg(windows)]
        let lookup = {
            let mut last_musicbrainz_request = None;
            move |artist: &str,
                  album: &str,
                  enabled: &AtomicBool,
                  active_generation: &AtomicU64,
                  request_generation: u64| {
                lookup_public_cover_art(
                    artist,
                    album,
                    enabled,
                    active_generation,
                    request_generation,
                    &mut last_musicbrainz_request,
                )
            }
        };
        #[cfg(not(windows))]
        let lookup = |_: &str, _: &str, _: &AtomicBool, _: &AtomicU64, _: u64| {
            Err(LookupFailure::Unavailable)
        };

        Self::with_lookup(lookup)
    }

    pub(crate) fn with_lookup(
        lookup: impl FnMut(&str, &str, &AtomicBool, &AtomicU64, u64) -> Result<String, LookupFailure>
        + Send
        + 'static,
    ) -> Self {
        let (requests, request_rx) = bounded::<LookupRequest>(MAX_PENDING_LOOKUPS);
        let (result_tx, results) = unbounded::<LookupResult>();
        let enabled = Arc::new(AtomicBool::new(false));
        let active_generation = Arc::new(AtomicU64::new(0));
        let enabled_worker = Arc::clone(&enabled);
        let generation_worker = Arc::clone(&active_generation);
        thread::Builder::new()
            .name("lunaria-cover-lookup".to_owned())
            .spawn(move || {
                run_lookup_worker(
                    request_rx,
                    result_tx,
                    enabled_worker,
                    generation_worker,
                    Box::new(lookup),
                );
            })
            .ok();

        Self {
            requests,
            results,
            enabled,
            active_generation,
            active_identity: None,
            generation: 0,
            cache: HashMap::new(),
            cache_order: VecDeque::new(),
            failure_retry_after: HashMap::new(),
            failure_order: VecDeque::new(),
            in_flight: HashSet::new(),
            status: LookupStatus::Disabled,
        }
    }

    pub fn status_label(&self) -> &'static str {
        self.status.label()
    }

    pub fn set_enabled(&mut self, enabled: bool) {
        self.enabled.store(enabled, Ordering::Release);
        if !enabled {
            self.set_active_identity(None);
        }
        self.collect_results();
    }

    pub fn image_for(&mut self, artist: &str, album: &str) -> Option<String> {
        self.collect_results();
        if !self.enabled.load(Ordering::Acquire) {
            self.set_active_identity(None);
            self.status = LookupStatus::Disabled;
            return None;
        }

        let artist = clip_metadata(artist);
        let album = clip_metadata(album);
        let Some(identity) = album_identity(&artist, &album) else {
            self.set_active_identity(None);
            self.status = LookupStatus::Idle;
            return None;
        };
        self.set_active_identity(Some(identity.clone()));

        if let Some(cached) = self.cache.get(&identity) {
            self.status = LookupStatus::Found;
            return Some(cached.clone());
        }
        if self.in_flight.contains(&identity) {
            self.status = LookupStatus::Searching;
            return None;
        }
        if let Some((_, failure)) = self
            .failure_retry_after
            .get(&identity)
            .filter(|(retry_at, _)| Instant::now() < *retry_at)
        {
            self.status = match failure {
                LookupFailure::NoMatch => LookupStatus::NoMatch,
                LookupFailure::Unavailable | LookupFailure::UnavailableFor(_) => {
                    LookupStatus::Unavailable
                }
            };
            return None;
        }
        self.remove_failure_backoff(&identity);

        self.in_flight.insert(identity.clone());
        self.status = LookupStatus::Searching;
        let request = LookupRequest {
            identity: identity.clone(),
            artist,
            album,
            generation: self.generation,
        };
        if let Err(TrySendError::Full(_) | TrySendError::Disconnected(_)) =
            self.requests.try_send(request)
        {
            self.in_flight.remove(&identity);
            self.insert_failure_backoff(identity, LookupFailure::Unavailable);
            self.status = LookupStatus::Unavailable;
        }
        None
    }

    pub fn clear_active_album(&mut self) {
        self.set_active_identity(None);
        self.collect_results();
        self.status = LookupStatus::Idle;
    }

    fn set_active_identity(&mut self, identity: Option<String>) {
        if self.active_identity != identity {
            self.generation = self.generation.wrapping_add(1);
            self.active_generation
                .store(self.generation, Ordering::Release);
            self.active_identity = identity;
        }
    }

    fn collect_results(&mut self) {
        while let Ok(result) = self.results.try_recv() {
            self.in_flight.remove(&result.identity);
            if result.generation == self.generation
                && self.active_identity.as_deref() == Some(result.identity.as_str())
                && self.enabled.load(Ordering::Acquire)
            {
                match result.result {
                    Ok(image_url) => {
                        self.remove_failure_backoff(&result.identity);
                        self.insert_cache(result.identity, image_url);
                        self.status = LookupStatus::Found;
                    }
                    Err(failure) => {
                        self.insert_failure_backoff(result.identity, failure);
                        self.status = match failure {
                            LookupFailure::NoMatch => LookupStatus::NoMatch,
                            LookupFailure::Unavailable | LookupFailure::UnavailableFor(_) => {
                                LookupStatus::Unavailable
                            }
                        };
                    }
                }
            }
        }
    }

    fn insert_cache(&mut self, identity: String, image_url: String) {
        if !self.cache.contains_key(&identity)
            && self.cache.len() == MAX_CACHED_ALBUMS
            && let Some(oldest) = self.cache_order.pop_front()
        {
            self.cache.remove(&oldest);
        }
        if !self.cache.contains_key(&identity) {
            self.cache_order.push_back(identity.clone());
        }
        self.cache.insert(identity, image_url);
    }

    fn insert_failure_backoff(&mut self, identity: String, failure: LookupFailure) {
        let cooldown = match failure {
            LookupFailure::UnavailableFor(duration) => duration.max(FAILED_LOOKUP_RETRY_COOLDOWN),
            LookupFailure::NoMatch | LookupFailure::Unavailable => FAILED_LOOKUP_RETRY_COOLDOWN,
        };
        self.remove_failure_backoff(&identity);
        if self.failure_retry_after.len() == MAX_CACHED_ALBUMS
            && let Some(oldest) = self.failure_order.pop_front()
        {
            self.failure_retry_after.remove(&oldest);
        }
        self.failure_order.push_back(identity.clone());
        self.failure_retry_after
            .insert(identity, (Instant::now() + cooldown, failure));
    }

    fn remove_failure_backoff(&mut self, identity: &str) {
        self.failure_retry_after.remove(identity);
        self.failure_order.retain(|entry| entry != identity);
    }
}

impl Default for PublicCoverLookup {
    fn default() -> Self {
        Self::new()
    }
}

fn run_lookup_worker(
    requests: Receiver<LookupRequest>,
    results: Sender<LookupResult>,
    enabled: Arc<AtomicBool>,
    active_generation: Arc<AtomicU64>,
    mut lookup: Box<LookupFn>,
) {
    while let Ok(request) = requests.recv() {
        let result = if enabled.load(Ordering::Acquire)
            && active_generation.load(Ordering::Acquire) == request.generation
        {
            lookup(
                &request.artist,
                &request.album,
                &enabled,
                &active_generation,
                request.generation,
            )
        } else {
            Err(LookupFailure::Unavailable)
        };
        let _ = results.send(LookupResult {
            identity: request.identity,
            generation: request.generation,
            result,
        });
    }
}

fn clip_metadata(value: &str) -> String {
    value
        .trim()
        .chars()
        .take(MAX_METADATA_FIELD_CHARS)
        .collect()
}

fn album_identity(artist: &str, album: &str) -> Option<String> {
    let artist = artist.trim();
    let album = album.trim();
    if artist.is_empty()
        || album.is_empty()
        || artist.eq_ignore_ascii_case("unknown artist")
        || album.eq_ignore_ascii_case("unknown album")
    {
        return None;
    }
    Some(format!(
        "{}\0{}",
        artist.to_lowercase(),
        album.to_lowercase()
    ))
}

#[cfg(windows)]
fn is_current_lookup_enabled(enabled: &AtomicBool, generation: &AtomicU64, expected: u64) -> bool {
    enabled.load(Ordering::Acquire) && generation.load(Ordering::Acquire) == expected
}

#[cfg(any(windows, test))]
fn musicbrainz_search_path(artist: &str, album: &str) -> String {
    let query = musicbrainz_search_query(artist, album);
    format!(
        "/ws/2/release-group/?query={}&fmt=json&limit=10",
        encode_query_component(&query)
    )
}

#[cfg(any(windows, test))]
fn musicbrainz_search_query(artist: &str, album: &str) -> String {
    let lead_artist = main_artists(artist)
        .first()
        .copied()
        .unwrap_or(artist.trim());
    let album = escape_musicbrainz_value(strip_store_suffixes(album));
    let full = escape_musicbrainz_value(artist.trim());
    let lead = escape_musicbrainz_value(lead_artist);
    if full == lead {
        format!("releasegroup:\"{album}\" AND artist:\"{full}\"")
    } else {
        format!("releasegroup:\"{album}\" AND (artist:\"{full}\" OR artist:\"{lead}\")")
    }
}

/// Removes trailing store labels such as `[Explicit]` or ` - Single` that MusicBrainz omits.
///
/// Labels naming a different recording, such as remixes, stay because their covers differ.
#[cfg(any(windows, test))]
fn strip_store_suffixes(album: &str) -> &str {
    let mut title = album.trim();
    while let Some(shorter) = strip_bracketed_label(title)
        .or_else(|| strip_release_type(title))
        .filter(|shorter| !shorter.is_empty())
    {
        title = shorter;
    }
    title
}

#[cfg(any(windows, test))]
fn strip_bracketed_label(title: &str) -> Option<&str> {
    let (inner, open) = title
        .strip_suffix(']')
        .map(|inner| (inner, '['))
        .or_else(|| title.strip_suffix(')').map(|inner| (inner, '(')))?;
    let (base, label) = inner.rsplit_once(open)?;
    let label = label.trim().to_lowercase();
    let is_store_label = matches!(
        label.as_str(),
        "explicit"
            | "explicit version"
            | "clean"
            | "clean version"
            | "standard version"
            | "standard edition"
            | "deluxe"
            | "deluxe edition"
            | "deluxe version"
            | "expanded edition"
            | "bonus track version"
            | "remastered"
    ) || ["feat.", "feat ", "ft.", "ft ", "featuring "]
        .iter()
        .any(|prefix| label.starts_with(prefix));
    is_store_label.then(|| base.trim_end())
}

#[cfg(any(windows, test))]
fn strip_release_type(title: &str) -> Option<&str> {
    [" - Single", " - EP"].iter().find_map(|suffix| {
        let (base, tail) = title.split_at_checked(title.len().checked_sub(suffix.len())?)?;
        tail.eq_ignore_ascii_case(suffix).then(|| base.trim_end())
    })
}

/// Splits a tagged artist into its main artists, leaving out featured guests.
#[cfg(any(windows, test))]
fn main_artists(artist: &str) -> Vec<&str> {
    // ASCII lowercasing keeps byte offsets valid for the original string.
    let lower = artist.to_ascii_lowercase();
    let main_end = [" feat. ", " feat ", " ft. ", " ft ", " featuring "]
        .iter()
        .filter_map(|marker| lower.find(marker))
        .min()
        .unwrap_or(artist.len());
    artist[..main_end]
        .split(" & ")
        .flat_map(|part| part.split([',', ';']))
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .collect()
}

#[cfg(any(windows, test))]
fn escape_musicbrainz_value(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

#[cfg(any(windows, test))]
fn encode_query_component(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(char::from(byte));
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

#[cfg(any(windows, test))]
fn is_musicbrainz_id(value: &str) -> bool {
    let mut parts = value.split('-');
    [8, 4, 4, 4, 12].iter().all(|expected| {
        parts.next().is_some_and(|part| {
            part.len() == *expected && part.bytes().all(|byte| byte.is_ascii_hexdigit())
        })
    }) && parts.next().is_none()
}

#[cfg(any(windows, test))]
fn cover_art_archive_front_url(release_group_id: &str) -> Option<String> {
    if !is_musicbrainz_id(release_group_id) {
        return None;
    }
    Some(format!(
        "https://{COVER_ART_ARCHIVE_HOST}/release-group/{release_group_id}/front-500"
    ))
}

/// Folds case, whitespace, and the typographic punctuation MusicBrainz prefers over ASCII.
#[cfg(any(windows, test))]
fn normalize_for_match(value: &str) -> String {
    let mut folded = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '\u{2018}' | '\u{2019}' | '\u{02BC}' | '\u{2032}' | '`' => folded.push('\''),
            '\u{201C}' | '\u{201D}' | '\u{2033}' => folded.push('"'),
            '\u{2010}'..='\u{2015}' | '\u{2212}' => folded.push('-'),
            '\u{2026}' => folded.push_str("..."),
            _ => folded.extend(ch.to_lowercase()),
        }
    }
    folded.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(any(windows, test))]
fn normalize_artist(value: &str) -> String {
    normalize_for_match(value).replace(" and ", " & ")
}

#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
#[cfg(any(windows, test))]
enum ArtistMatch {
    FullCredit,
    CreditedArtists,
}

/// Cover URLs for release groups matching the tags, closest title and artist match first.
///
/// Search results do not say whether artwork exists, so callers must check each URL.
#[cfg(any(windows, test))]
pub(crate) fn matching_release_group_cover_urls(
    response: &serde_json::Value,
    artist: &str,
    album: &str,
) -> Vec<String> {
    let Some(groups) = response
        .get("release-groups")
        .and_then(serde_json::Value::as_array)
    else {
        return Vec::new();
    };
    let wanted_album = normalize_for_match(album);
    let wanted_base_album = normalize_for_match(strip_store_suffixes(album));
    let mut matches: Vec<_> = groups
        .iter()
        .filter_map(|group| {
            let title = normalize_for_match(group.get("title")?.as_str()?);
            let is_exact_title = title == wanted_album;
            if !is_exact_title && title != wanted_base_album {
                return None;
            }
            let artist_match = match_release_group_artist(group, artist)?;
            let url = cover_art_archive_front_url(group.get("id")?.as_str()?)?;
            Some(((!is_exact_title, artist_match), url))
        })
        .collect();
    matches.sort_by_key(|(rank, _)| *rank);
    matches.into_iter().map(|(_, url)| url).collect()
}

#[cfg(any(windows, test))]
fn match_release_group_artist(group: &serde_json::Value, artist: &str) -> Option<ArtistMatch> {
    let credits = group.get("artist-credit")?.as_array()?;
    let mut full_credit = String::new();
    let mut credit_names = Vec::with_capacity(credits.len());
    for credit in credits {
        let Some(name) = credit
            .get("name")
            .or_else(|| credit.pointer("/artist/name"))
            .and_then(serde_json::Value::as_str)
        else {
            continue;
        };
        full_credit.push_str(name);
        if let Some(join_phrase) = credit.get("joinphrase").and_then(serde_json::Value::as_str) {
            full_credit.push_str(join_phrase);
        }
        credit_names.push(normalize_artist(name));
    }

    // Check the whole name before splitting: "Simon & Garfunkel" is a single credit.
    let wanted = normalize_artist(artist);
    if normalize_artist(&full_credit) == wanted {
        return Some(ArtistMatch::FullCredit);
    }
    let wanted_artists = main_artists(artist);
    let has_every_artist = !wanted_artists.is_empty()
        && wanted_artists
            .iter()
            .all(|name| credit_names.contains(&normalize_artist(name)));
    (credit_names.contains(&wanted) || has_every_artist).then_some(ArtistMatch::CreditedArtists)
}

/// Returns the first candidate whose artwork exists, skipping those reported missing.
#[cfg(any(windows, test))]
fn first_available_cover(
    candidates: Vec<String>,
    mut check: impl FnMut(&str) -> Result<(), LookupFailure>,
) -> Result<String, LookupFailure> {
    for url in candidates.into_iter().take(MAX_COVER_CANDIDATES) {
        match check(&url) {
            Ok(()) => return Ok(url),
            Err(LookupFailure::NoMatch) => {}
            Err(failure) => return Err(failure),
        }
    }
    Err(LookupFailure::NoMatch)
}

#[cfg(windows)]
fn lookup_public_cover_art(
    artist: &str,
    album: &str,
    enabled: &AtomicBool,
    active_generation: &AtomicU64,
    generation: u64,
    last_musicbrainz_request: &mut Option<Instant>,
) -> Result<String, LookupFailure> {
    if !is_current_lookup_enabled(enabled, active_generation, generation) {
        return Err(LookupFailure::Unavailable);
    }

    let groups = request_musicbrainz_json(
        "musicbrainz.org",
        &musicbrainz_search_path(artist, album),
        last_musicbrainz_request,
        enabled,
        active_generation,
        generation,
    )?;
    if !is_current_lookup_enabled(enabled, active_generation, generation) {
        return Err(LookupFailure::Unavailable);
    }
    first_available_cover(
        matching_release_group_cover_urls(&groups, artist, album),
        |url| {
            let path = url
                .strip_prefix("https://")
                .and_then(|rest| rest.strip_prefix(COVER_ART_ARCHIVE_HOST))
                .ok_or(LookupFailure::NoMatch)?;
            bounded_request_with_wait(
                || {
                    if !is_current_lookup_enabled(enabled, active_generation, generation) {
                        return Err(RequestFailure::Permanent);
                    }
                    cover_exists(path)
                },
                |duration| wait_until_enabled(duration, enabled, active_generation, generation),
            )
        },
    )
}

#[cfg(windows)]
fn request_musicbrainz_json(
    host: &str,
    path: &str,
    last_musicbrainz_request: &mut Option<Instant>,
    enabled: &AtomicBool,
    active_generation: &AtomicU64,
    generation: u64,
) -> Result<serde_json::Value, LookupFailure> {
    bounded_request_with_wait(
        || {
            if wait_musicbrainz_rate_limit(
                last_musicbrainz_request,
                enabled,
                active_generation,
                generation,
            )
            .is_none()
            {
                return Err(RequestFailure::Permanent);
            }
            get_json(host, path)
        },
        |duration| wait_until_enabled(duration, enabled, active_generation, generation),
    )
}

#[cfg(any(windows, test))]
pub(crate) fn bounded_request_with_wait<T>(
    mut request: impl FnMut() -> Result<T, RequestFailure>,
    mut wait: impl FnMut(Duration) -> bool,
) -> Result<T, LookupFailure> {
    let mut waited = Duration::ZERO;
    for attempt in 0..MAX_MUSICBRAINZ_ATTEMPTS {
        match request() {
            Ok(value) => return Ok(value),
            Err(RequestFailure::Retryable(retry_after))
                if attempt + 1 < MAX_MUSICBRAINZ_ATTEMPTS =>
            {
                let exponential_backoff = Duration::from_secs(1_u64 << attempt.min(5));
                let delay = retry_after
                    .unwrap_or(Duration::ZERO)
                    .max(exponential_backoff)
                    .max(MUSICBRAINZ_INTERVAL);
                if delay > MAX_MUSICBRAINZ_RETRY_BUDGET.saturating_sub(waited) {
                    return Err(LookupFailure::UnavailableFor(delay));
                }
                if !wait(delay) {
                    return Err(LookupFailure::Unavailable);
                }
                waited = waited.saturating_add(delay);
            }
            Err(RequestFailure::NotFound) => return Err(LookupFailure::NoMatch),
            Err(RequestFailure::Retryable(retry_after)) => {
                return Err(LookupFailure::UnavailableFor(
                    retry_after.unwrap_or(FAILED_LOOKUP_RETRY_COOLDOWN),
                ));
            }
            Err(RequestFailure::Permanent) => {
                return Err(LookupFailure::Unavailable);
            }
        }
    }
    Err(LookupFailure::Unavailable)
}

#[cfg(any(windows, test))]
fn parse_retry_after(value: &str, now_unix_seconds: u64) -> Option<Duration> {
    let value = value.trim();
    if let Ok(seconds) = value.parse::<u64>() {
        return Some(Duration::from_secs(seconds));
    }
    let retry_at = parse_http_date_unix_seconds(value)?;
    Some(Duration::from_secs(
        retry_at.saturating_sub(now_unix_seconds),
    ))
}

#[cfg(any(windows, test))]
fn parse_http_date_unix_seconds(value: &str) -> Option<u64> {
    let mut parts = value.split_whitespace();
    let weekday = parts.next()?.strip_suffix(',')?;
    if !matches!(
        weekday,
        "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun"
    ) {
        return None;
    }
    let day = parts.next()?.parse::<u32>().ok()?;
    let month = match parts.next()? {
        "Jan" => 1,
        "Feb" => 2,
        "Mar" => 3,
        "Apr" => 4,
        "May" => 5,
        "Jun" => 6,
        "Jul" => 7,
        "Aug" => 8,
        "Sep" => 9,
        "Oct" => 10,
        "Nov" => 11,
        "Dec" => 12,
        _ => return None,
    };
    let year_text = parts.next()?;
    if year_text.len() != 4 || !year_text.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let year = year_text.parse::<i64>().ok()?;
    let mut time = parts.next()?.split(':');
    let hour = time.next()?.parse::<u32>().ok()?;
    let minute = time.next()?.parse::<u32>().ok()?;
    let second = time.next()?.parse::<u32>().ok()?;
    if time.next().is_some()
        || parts.next()? != "GMT"
        || parts.next().is_some()
        || !(1601..=9999).contains(&year)
        || hour > 23
        || minute > 59
        || second > 60
    {
        return None;
    }
    let month_days = match month {
        2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    if !(1..=month_days).contains(&day) {
        return None;
    }

    let adjusted_year = year - i64::from(month <= 2);
    let era = adjusted_year.div_euclid(400);
    let year_of_era = adjusted_year - era * 400;
    let adjusted_month = i64::from(month) + if month > 2 { -3 } else { 9 };
    let day_of_year = (153 * adjusted_month + 2) / 5 + i64::from(day) - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    let days_since_epoch = era * 146_097 + day_of_era - 719_468;
    let seconds = days_since_epoch * 86_400
        + i64::from(hour) * 3_600
        + i64::from(minute) * 60
        + i64::from(second);
    u64::try_from(seconds).ok()
}

#[cfg(windows)]
fn wait_musicbrainz_rate_limit(
    last_request: &mut Option<Instant>,
    enabled: &AtomicBool,
    generation: &AtomicU64,
    expected_generation: u64,
) -> Option<()> {
    let remaining = remaining_rate_limit_delay(*last_request, Instant::now(), MUSICBRAINZ_INTERVAL);
    if !wait_until_enabled(remaining, enabled, generation, expected_generation) {
        return None;
    }
    *last_request = Some(Instant::now());
    Some(())
}

#[cfg(windows)]
fn wait_until_enabled(
    delay: Duration,
    enabled: &AtomicBool,
    generation: &AtomicU64,
    expected_generation: u64,
) -> bool {
    let deadline = Instant::now() + delay;
    loop {
        if !is_current_lookup_enabled(enabled, generation, expected_generation) {
            return false;
        }
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return true;
        }
        thread::sleep(remaining.min(Duration::from_millis(50)));
    }
}

#[cfg(any(windows, test))]
fn remaining_rate_limit_delay(
    last_request: Option<Instant>,
    now: Instant,
    interval: Duration,
) -> Duration {
    last_request.map_or(Duration::ZERO, |last| {
        interval.saturating_sub(now.saturating_duration_since(last))
    })
}

#[cfg(windows)]
fn get_json(host: &str, path: &str) -> Result<serde_json::Value, RequestFailure> {
    let body = https_request("GET", host, path, |status| status == 200)?;
    serde_json::from_slice(&body).map_err(|_| RequestFailure::Permanent)
}

/// Cover Art Archive redirects to the image when it exists and returns 404 otherwise.
#[cfg(windows)]
fn cover_exists(path: &str) -> Result<(), RequestFailure> {
    https_request("HEAD", COVER_ART_ARCHIVE_HOST, path, |status| {
        matches!(status, 200 | 302 | 307)
    })
    .map(|_| ())
}

#[cfg(windows)]
fn https_request(
    method: &str,
    host: &str,
    path: &str,
    is_success: impl Fn(u32) -> bool,
) -> Result<Vec<u8>, RequestFailure> {
    use std::ffi::c_void;

    use windows::Win32::Networking::WinHttp::{
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_OPTION_REDIRECT_POLICY,
        WINHTTP_OPTION_REDIRECT_POLICY_NEVER, WINHTTP_QUERY_CUSTOM, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_STATUS_CODE, WinHttpCloseHandle, WinHttpConnect, WinHttpOpen,
        WinHttpOpenRequest, WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData,
        WinHttpReceiveResponse, WinHttpSendRequest, WinHttpSetOption, WinHttpSetTimeouts,
    };
    use windows::core::PCWSTR;

    struct Handle(*mut c_void);
    impl Drop for Handle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                // SAFETY: this wrapper owns the non-null handle and closes it once.
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    const MAX_RESPONSE_BYTES: usize = 512 * 1024;
    const NETWORK_TIMEOUT_MS: i32 = 3_000;

    let agent: Vec<u16> = USER_AGENT.encode_utf16().chain([0]).collect();
    let host_wide: Vec<u16> = host.encode_utf16().chain([0]).collect();
    let path_wide: Vec<u16> = path.encode_utf16().chain([0]).collect();
    // SAFETY: `agent` is NUL-terminated and outlives the call.
    let session = unsafe {
        WinHttpOpen(
            PCWSTR::from_raw(agent.as_ptr()),
            WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        )
    };
    if session.is_null() {
        return Err(RequestFailure::Retryable(None));
    }
    let session = Handle(session);
    // SAFETY: `session` is a live handle and the option buffer outlives the call.
    unsafe {
        WinHttpSetTimeouts(
            session.0,
            NETWORK_TIMEOUT_MS,
            NETWORK_TIMEOUT_MS,
            NETWORK_TIMEOUT_MS,
            NETWORK_TIMEOUT_MS,
        )
        .map_err(|_| RequestFailure::Retryable(None))?;
        let redirect_policy = WINHTTP_OPTION_REDIRECT_POLICY_NEVER.to_ne_bytes();
        WinHttpSetOption(
            Some(session.0),
            WINHTTP_OPTION_REDIRECT_POLICY,
            Some(&redirect_policy),
        )
        .map_err(|_| RequestFailure::Retryable(None))?;
    }

    // SAFETY: `session` is live and `host_wide` is NUL-terminated.
    let connection =
        unsafe { WinHttpConnect(session.0, PCWSTR::from_raw(host_wide.as_ptr()), 443, 0) };
    if connection.is_null() {
        return Err(RequestFailure::Retryable(None));
    }
    let connection = Handle(connection);
    let method: Vec<u16> = method.encode_utf16().chain([0]).collect();
    // SAFETY: `connection` is live and both strings are NUL-terminated.
    let request = unsafe {
        WinHttpOpenRequest(
            connection.0,
            PCWSTR::from_raw(method.as_ptr()),
            PCWSTR::from_raw(path_wide.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            std::ptr::null(),
            WINHTTP_FLAG_SECURE,
        )
    };
    if request.is_null() {
        return Err(RequestFailure::Retryable(None));
    }
    let request = Handle(request);
    // SAFETY: `request` is live and no request body or reserved pointer is passed.
    unsafe {
        WinHttpSendRequest(request.0, None, None, 0, 0, 0)
            .map_err(|_| RequestFailure::Retryable(None))?;
        WinHttpReceiveResponse(request.0, std::ptr::null_mut())
            .map_err(|_| RequestFailure::Retryable(None))?;
    }

    let mut status = 0u32;
    let mut status_len = std::mem::size_of::<u32>() as u32;
    // SAFETY: the buffer is a `u32` and `status_len` holds its size in bytes.
    unsafe {
        WinHttpQueryHeaders(
            request.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some((&mut status as *mut u32).cast()),
            &mut status_len,
            std::ptr::null_mut(),
        )
        .map_err(|_| RequestFailure::Retryable(None))?;
    }
    if status == 404 {
        return Err(RequestFailure::NotFound);
    }
    if status == 408 || status == 429 || (500..=599).contains(&status) {
        let header_name: Vec<u16> = "Retry-After\0".encode_utf16().collect();
        let mut header_value = [0u16; 128];
        let mut header_length = std::mem::size_of_val(&header_value) as u32;
        // SAFETY: `header_length` holds the byte size of `header_value`.
        let retry_after = unsafe {
            WinHttpQueryHeaders(
                request.0,
                WINHTTP_QUERY_CUSTOM,
                PCWSTR::from_raw(header_name.as_ptr()),
                Some(header_value.as_mut_ptr().cast()),
                &mut header_length,
                std::ptr::null_mut(),
            )
        }
        .ok()
        .and_then(|()| {
            let wide_length =
                (header_length as usize / std::mem::size_of::<u16>()).min(header_value.len());
            let value = String::from_utf16_lossy(&header_value[..wide_length]);
            let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?.as_secs();
            parse_retry_after(value.trim_matches('\0'), now)
        });
        return Err(RequestFailure::Retryable(retry_after));
    }
    if !is_success(status) {
        return Err(RequestFailure::Permanent);
    }

    let mut body = Vec::new();
    loop {
        let mut available = 0u32;
        // SAFETY: `request` is live and `available` is a valid out pointer.
        unsafe { WinHttpQueryDataAvailable(request.0, &mut available) }
            .map_err(|_| RequestFailure::Retryable(None))?;
        if available == 0 {
            break;
        }
        let remaining = MAX_RESPONSE_BYTES.saturating_sub(body.len());
        if remaining == 0 {
            return Err(RequestFailure::Permanent);
        }
        let mut chunk = vec![0u8; (available as usize).min(remaining)];
        let mut read = 0u32;
        // SAFETY: `chunk` is writable for the length passed.
        unsafe {
            WinHttpReadData(
                request.0,
                chunk.as_mut_ptr().cast(),
                chunk.len() as u32,
                &mut read,
            )
            .map_err(|_| RequestFailure::Retryable(None))?;
        }
        if read == 0 {
            break;
        }
        chunk.truncate(read as usize);
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicUsize;

    use crossbeam_channel::bounded;
    use serde_json::json;

    use super::*;

    fn wait_for_cover(
        manager: &mut PublicCoverLookup,
        artist: &str,
        album: &str,
    ) -> Option<String> {
        let deadline = Instant::now() + Duration::from_secs(2);
        while Instant::now() < deadline {
            if let Some(image) = manager.image_for(artist, album) {
                return Some(image);
            }
            thread::sleep(Duration::from_millis(5));
        }
        None
    }

    #[test]
    fn disabled_lookup_never_calls_the_injected_provider() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls_worker = Arc::clone(&calls);
        let mut manager = PublicCoverLookup::with_lookup(move |_, _, _, _, _| {
            calls_worker.fetch_add(1, Ordering::Relaxed);
            Ok("https://coverartarchive.org/release-group/48140466-cff6-3222-bd55-63c27e43190d/front-500".to_owned())
        });

        assert!(manager.image_for("Artist", "Album").is_none());
        thread::sleep(Duration::from_millis(20));
        assert_eq!(calls.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn lookup_caches_by_normalized_album_identity() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls_worker = Arc::clone(&calls);
        let mut manager = PublicCoverLookup::with_lookup(move |_, _, _, _, _| {
            calls_worker.fetch_add(1, Ordering::Relaxed);
            Ok("https://coverartarchive.org/release-group/48140466-cff6-3222-bd55-63c27e43190d/front-500".to_owned())
        });
        manager.set_enabled(true);

        assert!(wait_for_cover(&mut manager, "Artist", "Album").is_some());
        assert!(manager.image_for(" artist ", "ALBUM").is_some());
        assert_eq!(calls.load(Ordering::Relaxed), 1);
    }

    #[test]
    fn transient_lookup_failure_retries_after_cooldown() {
        let calls = Arc::new(AtomicUsize::new(0));
        let calls_worker = Arc::clone(&calls);
        let expected_url = "https://coverartarchive.org/release-group/800d1984-783e-4af4-8efa-7c0f8218e1b7/front-500";
        let mut manager = PublicCoverLookup::with_lookup(move |_, _, _, _, _| {
            if calls_worker.fetch_add(1, Ordering::Relaxed) == 0 {
                Err(LookupFailure::Unavailable)
            } else {
                Ok(expected_url.to_owned())
            }
        });
        manager.set_enabled(true);

        assert!(manager.image_for("Artist", "Album").is_none());
        let identity = album_identity("Artist", "Album").expect("valid album identity");
        let deadline = Instant::now() + Duration::from_secs(2);
        while manager.in_flight.contains(&identity) && Instant::now() < deadline {
            manager.image_for("Artist", "Album");
            thread::sleep(Duration::from_millis(5));
        }

        assert_eq!(calls.load(Ordering::Relaxed), 1);
        assert!(!manager.cache.contains_key(&identity));
        assert!(manager.failure_retry_after.contains_key(&identity));
        assert_eq!(manager.status, LookupStatus::Unavailable);
        assert_eq!(
            manager.status_label(),
            "Album cover: lookup unavailable; using your default image"
        );

        manager.failure_retry_after.insert(
            identity.clone(),
            (
                Instant::now() - Duration::from_secs(1),
                LookupFailure::Unavailable,
            ),
        );
        assert_eq!(
            wait_for_cover(&mut manager, "Artist", "Album").as_deref(),
            Some(expected_url)
        );
        assert_eq!(calls.load(Ordering::Relaxed), 2);
    }

    #[test]
    fn known_public_release_lookup_produces_the_caa_https_url() {
        let mut manager = PublicCoverLookup::with_lookup(move |artist, album, _, _, _| {
            (artist == "Pink Floyd" && album == "The Dark Side of the Moon")
                .then(|| {
                    cover_art_archive_front_url("800d1984-783e-4af4-8efa-7c0f8218e1b7")
                        .expect("valid MusicBrainz ID shape")
                })
                .ok_or(LookupFailure::NoMatch)
        });
        manager.set_enabled(true);

        assert_eq!(
            wait_for_cover(&mut manager, "Pink Floyd", "The Dark Side of the Moon").as_deref(),
            Some(
                "https://coverartarchive.org/release-group/800d1984-783e-4af4-8efa-7c0f8218e1b7/front-500"
            )
        );
    }

    #[test]
    fn stale_album_result_does_not_replace_the_active_track_cover() {
        let (started_tx, started_rx) = bounded::<()>(1);
        let (release_tx, release_rx) = bounded::<()>(1);
        let mut manager = PublicCoverLookup::with_lookup(move |_, album, _, _, _| {
            if album == "First Album" {
                let _ = started_tx.send(());
                let _ = release_rx.recv_timeout(Duration::from_secs(1));
            }
            Ok(format!(
                "https://covers.example.org/{}.jpg",
                album.replace(' ', "-")
            ))
        });
        manager.set_enabled(true);

        assert!(manager.image_for("Artist", "First Album").is_none());
        started_rx
            .recv_timeout(Duration::from_secs(1))
            .expect("first lookup started");
        assert!(manager.image_for("Artist", "Second Album").is_none());
        release_tx.send(()).expect("release first lookup");

        assert_eq!(
            wait_for_cover(&mut manager, "Artist", "Second Album").as_deref(),
            Some("https://covers.example.org/Second-Album.jpg")
        );
        let first_identity = album_identity("Artist", "First Album").expect("first album identity");
        assert!(!manager.cache.contains_key(&first_identity));
    }

    #[test]
    fn musicbrainz_search_uses_quoted_encoded_artist_and_album_values() {
        let known_track_path = musicbrainz_search_path("SLANDER & William Black", "Back To U");
        assert_eq!(
            known_track_path,
            "/ws/2/release-group/?query=releasegroup%3A%22Back%20To%20U%22%20AND%20%28artist%3A%22SLANDER%20%26%20William%20Black%22%20OR%20artist%3A%22SLANDER%22%29&fmt=json&limit=10"
        );

        let path = musicbrainz_search_path("A/B & C", "A \"quoted\" album");
        assert!(path.starts_with("/ws/2/release-group/?query="));
        assert!(path.contains("%2F"));
        assert!(path.contains("%26"));
        assert_eq!(
            path.matches('&').count(),
            2,
            "only parameter separators stay raw"
        );
        assert!(path.contains("fmt=json&limit=10"));
    }

    #[test]
    fn multi_artist_search_tries_full_credit_and_lead_artist() {
        let query = musicbrainz_search_query("Artist One & Artist Two", "Shared Album");
        assert_eq!(
            query,
            "releasegroup:\"Shared Album\" AND (artist:\"Artist One & Artist Two\" OR artist:\"Artist One\")"
        );
        let single_artist = musicbrainz_search_query("Artist One", "Shared Album");
        assert_eq!(
            single_artist,
            "releasegroup:\"Shared Album\" AND artist:\"Artist One\""
        );
    }

    const GROUP_A: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const GROUP_B: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const BACK_TO_U: &str = "e7306fec-53a8-4e4c-8907-3f65c812a318";

    fn group_url(id: &str) -> String {
        format!("https://coverartarchive.org/release-group/{id}/front-500")
    }

    #[test]
    fn release_group_selection_requires_exact_album_and_every_tagged_artist() {
        let response = json!({
            "release-groups": [
                {"id": GROUP_A, "title": "Back To U", "artist-credit": [{"name": "SLANDER"}]},
                {
                    "id": GROUP_B,
                    "title": "Back To U (acoustic)",
                    "artist-credit": [
                        {"name": "SLANDER", "joinphrase": " & "},
                        {"name": "William Black"}
                    ]
                },
                {
                    "id": BACK_TO_U,
                    "title": "Back to U",
                    "artist-credit": [
                        {"name": "SLANDER", "joinphrase": " & "},
                        {"name": "William Black"}
                    ]
                }
            ]
        });
        assert_eq!(
            matching_release_group_cover_urls(&response, "SLANDER & William Black", "Back To U"),
            [group_url(BACK_TO_U)]
        );
    }

    #[test]
    fn band_name_containing_ampersand_matches_its_single_credit() {
        let response = json!({
            "release-groups": [
                {
                    "id": GROUP_A,
                    "title": "Bridge Over Troubled Water",
                    "artist-credit": [{"name": "Paul Simon"}]
                },
                {
                    "id": GROUP_B,
                    "title": "Bridge Over Troubled Water",
                    "artist-credit": [{"name": "Simon and Garfunkel"}]
                }
            ]
        });
        assert_eq!(
            matching_release_group_cover_urls(
                &response,
                "Simon & Garfunkel",
                "Bridge Over Troubled Water"
            ),
            [group_url(GROUP_B)]
        );
    }

    #[test]
    fn typographic_punctuation_and_unicode_case_match_plain_tags() {
        let response = json!({
            "release-groups": [
                {
                    "id": GROUP_A,
                    "title": "Sgt. Pepper\u{2019}s Lonely Hearts Club Band",
                    "artist-credit": [{"name": "The Beatles"}]
                },
                {
                    "id": GROUP_B,
                    "title": "\u{c9}toile \u{2013} Live\u{2026}",
                    "artist-credit": [{"name": "Beyonc\u{e9}"}]
                }
            ]
        });
        assert_eq!(
            matching_release_group_cover_urls(
                &response,
                "The Beatles",
                "Sgt. Pepper's Lonely Hearts Club Band"
            ),
            [group_url(GROUP_A)]
        );
        assert_eq!(
            matching_release_group_cover_urls(&response, "BEYONC\u{c9}", "\u{e9}toile - live..."),
            [group_url(GROUP_B)]
        );
    }

    #[test]
    fn store_suffixes_are_removed_but_distinct_recordings_are_kept() {
        for (tagged, expected) in [
            ("Back To U [Explicit]", "Back To U"),
            ("Project Of A Person [Clean]", "Project Of A Person"),
            (
                "Favourite Worst Nightmare (Standard Version)",
                "Favourite Worst Nightmare",
            ),
            ("Keep U Warm (ft. Jordan Shaw)", "Keep U Warm"),
            ("Song (feat. Guest) [Explicit]", "Song"),
            ("Song - Single", "Song"),
            (
                "The Shadow Realm (Remixes) [Explicit]",
                "The Shadow Realm (Remixes)",
            ),
            ("V\u{1ec1} (Cukak Remix)", "V\u{1ec1} (Cukak Remix)"),
            ("KGM (irl)*", "KGM (irl)*"),
            ("[Explicit]", "[Explicit]"),
            ("\u{1ec1}", "\u{1ec1}"),
        ] {
            assert_eq!(strip_store_suffixes(tagged), expected, "{tagged}");
        }
    }

    #[test]
    fn explicit_album_tag_matches_the_plain_release_group() {
        let response = json!({
            "release-groups": [
                {
                    "id": GROUP_A,
                    "title": "Back to U (Remixes)",
                    "artist-credit": [{"name": "SLANDER & William Black"}]
                },
                {
                    "id": BACK_TO_U,
                    "title": "Back to U",
                    "artist-credit": [
                        {"name": "SLANDER", "joinphrase": " & "},
                        {"name": "William Black"}
                    ]
                }
            ]
        });
        assert_eq!(
            matching_release_group_cover_urls(
                &response,
                "SLANDER & William Black",
                "Back To U [Explicit]"
            ),
            [group_url(BACK_TO_U)]
        );
    }

    #[test]
    fn main_artists_split_lists_and_drop_featured_guests() {
        assert_eq!(
            main_artists("Promoting Sounds, Sleep.Ing & Foster feat. BoyFifty"),
            ["Promoting Sounds", "Sleep.Ing", "Foster"]
        );
        assert_eq!(main_artists("owtiss Feat. dom!"), ["owtiss"]);
        assert_eq!(main_artists("The Featherweights"), ["The Featherweights"]);
        assert!(main_artists(" & ").is_empty());
    }

    #[test]
    fn exact_artist_credit_ranks_before_a_shared_credit() {
        let response = json!({
            "release-groups": [
                {
                    "id": GROUP_A,
                    "title": "Same Title",
                    "artist-credit": [
                        {"name": "Artist", "joinphrase": " feat. "},
                        {"name": "Guest"}
                    ]
                },
                {"id": GROUP_B, "title": "Same Title", "artist-credit": [{"name": "Artist"}]}
            ]
        });
        assert_eq!(
            matching_release_group_cover_urls(&response, "Artist", "Same Title"),
            [group_url(GROUP_B), group_url(GROUP_A)]
        );
    }

    #[test]
    fn missing_artwork_falls_through_to_the_next_candidate_or_reports_no_match() {
        let candidates = || vec![group_url(GROUP_A), group_url(GROUP_B)];
        let only_b = |url: &str| {
            if url.contains(GROUP_B) {
                Ok(())
            } else {
                Err(LookupFailure::NoMatch)
            }
        };
        assert_eq!(
            first_available_cover(candidates(), only_b),
            Ok(group_url(GROUP_B))
        );
        assert_eq!(
            first_available_cover(candidates(), |_| Err(LookupFailure::NoMatch)),
            Err(LookupFailure::NoMatch)
        );
        assert_eq!(
            first_available_cover(candidates(), |_| Err(LookupFailure::Unavailable)),
            Err(LookupFailure::Unavailable)
        );
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "contacts MusicBrainz and Cover Art Archive"]
    fn live_lookup_finds_previously_missed_covers() {
        let enabled = AtomicBool::new(true);
        let generation = AtomicU64::new(1);
        let mut last_request = None;
        for (artist, album) in [
            ("SLANDER & William Black", "Back To U [Explicit]"),
            ("Lund", "Broken [Explicit]"),
            (
                "Arctic Monkeys",
                "Favourite Worst Nightmare (Standard Version)",
            ),
            ("Mac DeMarco", "Salad Days"),
            ("sombr", "back to friends"),
            ("Dabin", "Between Broken"),
            ("Simon & Garfunkel", "Bridge Over Troubled Water"),
            ("The Beatles", "Sgt. Pepper's Lonely Hearts Club Band"),
            ("Kate Bush", "Hounds of Love"),
        ] {
            let result =
                lookup_public_cover_art(artist, album, &enabled, &generation, 1, &mut last_request);
            println!("{artist} / {album}: {result:?}");
            assert!(result.is_ok(), "{artist} / {album}: {result:?}");
        }
    }

    #[test]
    fn bounded_request_recovers_after_two_503s_and_honors_retry_after_backoff() {
        let retries = Arc::new(AtomicUsize::new(0));
        let retry_calls = Arc::clone(&retries);
        let mut waits = Vec::new();
        let result = bounded_request_with_wait(
            || {
                if retry_calls.fetch_add(1, Ordering::Relaxed) < 2 {
                    Err(RequestFailure::Retryable(Some(Duration::from_secs(1))))
                } else {
                    Ok("fixture")
                }
            },
            |delay| {
                waits.push(delay);
                true
            },
        );
        assert_eq!(result, Ok("fixture"));
        assert_eq!(retries.load(Ordering::Relaxed), 3);
        assert_eq!(waits, [Duration::from_secs(1), Duration::from_secs(2)]);

        let no_match_calls = Arc::new(AtomicUsize::new(0));
        let no_match_worker = Arc::clone(&no_match_calls);
        let result = bounded_request_with_wait::<()>(
            || {
                no_match_worker.fetch_add(1, Ordering::Relaxed);
                Err(RequestFailure::NotFound)
            },
            |_| panic!("a 404 must not retry"),
        );
        assert_eq!(result, Err(LookupFailure::NoMatch));
        assert_eq!(no_match_calls.load(Ordering::Relaxed), 1);
    }

    #[test]
    fn retry_after_accepts_delta_seconds_and_http_dates() {
        assert_eq!(parse_retry_after("1", 0), Some(Duration::from_secs(1)));
        assert_eq!(
            parse_retry_after("Thu, 01 Jan 1970 00:02:00 GMT", 0),
            Some(Duration::from_secs(120))
        );
        assert_eq!(
            parse_retry_after("Thu, 01 Jan 1970 00:01:00 GMT", 120),
            Some(Duration::ZERO)
        );
        assert_eq!(parse_retry_after("not a date", 0), None);
        assert_eq!(parse_retry_after("Thu, 31 Feb 1970 00:01:00 GMT", 0), None);
    }

    #[test]
    fn no_match_status_is_distinct_from_service_unavailable() {
        let mut manager =
            PublicCoverLookup::with_lookup(|_, _, _, _, _| Err(LookupFailure::NoMatch));
        manager.set_enabled(true);
        assert!(manager.image_for("Artist", "Album").is_none());
        let deadline = Instant::now() + Duration::from_secs(1);
        while manager.status == LookupStatus::Searching && Instant::now() < deadline {
            manager.image_for("Artist", "Album");
            thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(manager.status, LookupStatus::NoMatch);
        assert_eq!(
            manager.status_label(),
            "Album cover: not found; using your default image"
        );
    }

    #[test]
    fn accepts_only_musicbrainz_uuid_shape_for_constructed_cover_paths() {
        let release_id = "800d1984-783e-4af4-8efa-7c0f8218e1b7";
        assert!(is_musicbrainz_id(release_id));
        assert_eq!(
            cover_art_archive_front_url(release_id).as_deref(),
            Some(
                "https://coverartarchive.org/release-group/800d1984-783e-4af4-8efa-7c0f8218e1b7/front-500"
            )
        );
        assert!(cover_art_archive_front_url("not-a-release-id").is_none());
        assert!(!is_musicbrainz_id("not-a-release-id"));
    }

    #[test]
    fn musicbrainz_request_delay_respects_one_request_per_second() {
        let last = Instant::now();
        assert_eq!(
            remaining_rate_limit_delay(
                Some(last),
                last + Duration::from_millis(750),
                MUSICBRAINZ_INTERVAL
            ),
            Duration::from_millis(250)
        );
        assert_eq!(
            remaining_rate_limit_delay(
                Some(last),
                last + MUSICBRAINZ_INTERVAL,
                MUSICBRAINZ_INTERVAL
            ),
            Duration::ZERO
        );
    }
}
