//! Pure-Rust `.lrc` and Enhanced LRC (`.elrc`) synced and unsynced lyrics parser.

/// Single word/syllable span inside an Enhanced LRC lyric line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LyricWord {
    /// Start timestamp in milliseconds from track start.
    pub start_ms: u64,
    /// Optional end timestamp in milliseconds (from the following `<mm:ss.xx>` tag).
    pub end_ms: Option<u64>,
    /// Word or syllable text (retaining trailing whitespace separator when present).
    pub text: String,
}

/// Single timestamped (or unsynced) lyric line.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LyricLine {
    /// Timestamp in milliseconds from track start.
    pub timestamp_ms: u64,
    /// Clean lyric text for this line (inline tags and speaker prefixes removed).
    pub text: String,
    /// Optional word/syllable timing spans for Enhanced LRC karaoke highlighting.
    pub words: Vec<LyricWord>,
    /// Optional speaker/voice tag (e.g. `"v1"`, `"v2"`).
    pub voice: Option<String>,
    /// `true` when marked as background vocal (`[bg:...]` or `bg:`).
    pub is_background: bool,
}

/// Parsed lyrics document with sync status and provenance label.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedLyrics {
    /// Ordered lyric lines.
    pub lines: Vec<LyricLine>,
    /// `true` when timestamps were present in the source.
    pub is_synced: bool,
    /// Human-readable origin label (e.g. `"Local .lrc file"`).
    pub source_label: String,
}

fn is_metadata_tag_line(line: &str) -> bool {
    let Some(inner) = line.strip_prefix('[').and_then(|s| s.strip_suffix(']')) else {
        return false;
    };
    let Some((tag, _)) = inner.split_once(':') else {
        return false;
    };
    matches!(
        tag.trim().to_ascii_lowercase().as_str(),
        "ar" | "ti"
            | "al"
            | "au"
            | "by"
            | "re"
            | "ve"
            | "length"
            | "la"
            | "lang"
            | "tool"
            | "id"
            | "hash"
            | "total"
            | "itunes"
    )
}

fn parse_offset_line(line: &str) -> Option<i64> {
    let inner = line.strip_prefix('[')?.strip_suffix(']')?;
    let (tag, value) = inner.split_once(':')?;
    if tag.trim().eq_ignore_ascii_case("offset") {
        value.trim().parse::<i64>().ok()
    } else {
        None
    }
}

fn shift_timestamp(ts: u64, offset_ms: i64) -> u64 {
    if offset_ms >= 0 {
        ts.saturating_add(offset_ms as u64)
    } else {
        ts.saturating_sub(offset_ms.unsigned_abs())
    }
}

fn parse_timestamp_token(token: &str) -> Option<u64> {
    let (min_str, rest) = token.split_once(':')?;
    if min_str.is_empty() || min_str.len() > 3 || !min_str.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }

    let (sec_str, frac_str) = match rest.find(['.', ':']) {
        Some(sep_idx) => (&rest[..sep_idx], &rest[sep_idx + 1..]),
        None => (rest, ""),
    };

    if !(1..=2).contains(&sec_str.len()) || !sec_str.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }

    if !frac_str.is_empty()
        && (!(1..=3).contains(&frac_str.len()) || !frac_str.bytes().all(|b| b.is_ascii_digit()))
    {
        return None;
    }

    let minutes = min_str.parse::<u64>().ok()?;
    let seconds = sec_str.parse::<u64>().ok()?;
    let millis = match frac_str.len() {
        0 => 0,
        1 => frac_str.parse::<u64>().ok()?.saturating_mul(100),
        2 => frac_str.parse::<u64>().ok()?.saturating_mul(10),
        _ => frac_str.get(..3)?.parse::<u64>().ok()?,
    };

    Some(
        minutes
            .saturating_mul(60_000)
            .saturating_add(seconds.saturating_mul(1_000))
            .saturating_add(millis),
    )
}

fn extract_timestamps_and_text(line: &str) -> (Vec<u64>, String) {
    let mut timestamps = Vec::new();
    let mut text = String::with_capacity(line.len());
    let bytes = line.as_bytes();
    let mut cursor = 0;

    while cursor < bytes.len() {
        if bytes[cursor] == b'['
            && let Some(rel_close) = line[cursor + 1..].find(']')
        {
            let inner = &line[cursor + 1..cursor + 1 + rel_close];
            if let Some(ts) = parse_timestamp_token(inner) {
                timestamps.push(ts);
                cursor = cursor + 1 + rel_close + 1;
                continue;
            }
        }

        if let Some(ch) = line[cursor..].chars().next() {
            text.push(ch);
            cursor += ch.len_utf8();
        } else {
            break;
        }
    }

    (timestamps, text.trim().to_owned())
}

fn try_unwrap_bg_bracket(s: &str) -> Option<&str> {
    let trimmed = s.trim();
    if trimmed.len() >= 5
        && trimmed
            .as_bytes()
            .get(..4)
            .is_some_and(|p| p.eq_ignore_ascii_case(b"[bg:"))
        && trimmed.ends_with(']')
    {
        Some(trimmed[4..trimmed.len() - 1].trim_start())
    } else {
        None
    }
}

fn strip_voice_and_bg_prefix(raw: &str) -> (&str, Option<String>, bool) {
    let mut cur = raw.trim_start();
    let mut voice: Option<String> = None;
    let mut is_background = false;

    if let Some(inner) = try_unwrap_bg_bracket(cur) {
        cur = inner;
        is_background = true;
    }

    if let Some(colon_idx) = cur.find(':')
        && (2..=6).contains(&colon_idx)
    {
        let tag = &cur[..colon_idx];
        if (tag.starts_with('v') || tag.starts_with('V'))
            && tag[1..].bytes().all(|b| b.is_ascii_digit())
        {
            voice = Some(tag.to_ascii_lowercase());
            cur = cur[colon_idx + 1..].trim_start();
        } else if tag.eq_ignore_ascii_case("bg") {
            is_background = true;
            cur = cur[colon_idx + 1..].trim_start();
        }
    }

    if let Some(inner) = try_unwrap_bg_bracket(cur) {
        cur = inner;
        is_background = true;
    }

    if cur
        .as_bytes()
        .get(..3)
        .is_some_and(|p| p.eq_ignore_ascii_case(b"bg:"))
    {
        is_background = true;
        cur = cur[3..].trim_start();
    }

    (cur, voice, is_background)
}

fn strip_inline_bg_wrappers(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let bytes = raw.as_bytes();
    let mut i = 0;
    let mut bg_depth = 0usize;

    while i < bytes.len() {
        if bytes
            .get(i..i + 4)
            .is_some_and(|p| p.eq_ignore_ascii_case(b"[bg:"))
        {
            bg_depth += 1;
            i += 4;
            continue;
        }
        if bytes[i] == b']' && bg_depth > 0 {
            bg_depth -= 1;
            i += 1;
            continue;
        }
        if let Some(ch) = raw[i..].chars().next() {
            out.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }

    out
}

fn collapse_spaces(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut prev_space = false;
    for ch in raw.chars() {
        if ch.is_whitespace() {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        } else {
            out.push(ch);
            prev_space = false;
        }
    }
    out
}

fn parse_enhanced_words(
    raw: &str,
    offset_ms: i64,
    fallback_start_ms: Option<u64>,
) -> (String, Vec<LyricWord>) {
    let mut raw_segments: Vec<(Option<u64>, String)> = Vec::new();
    let mut current_ts: Option<u64> = None;
    let mut current_text = String::new();
    let mut saw_inline_ts = false;

    let bytes = raw.as_bytes();
    let mut cursor = 0;

    while cursor < bytes.len() {
        if bytes[cursor] == b'<'
            && let Some(rel_close) = raw[cursor + 1..].find('>')
        {
            let inner = &raw[cursor + 1..cursor + 1 + rel_close];
            if let Some(ts) = parse_timestamp_token(inner) {
                let shifted = shift_timestamp(ts, offset_ms);
                saw_inline_ts = true;
                raw_segments.push((current_ts, std::mem::take(&mut current_text)));
                current_ts = Some(shifted);
                cursor = cursor + 1 + rel_close + 1;
                continue;
            }
        }

        if let Some(ch) = raw[cursor..].chars().next() {
            current_text.push(ch);
            cursor += ch.len_utf8();
        } else {
            break;
        }
    }
    raw_segments.push((current_ts, current_text));

    if !saw_inline_ts {
        let plain = collapse_spaces(raw).trim().to_owned();
        return (plain, Vec::new());
    }

    let first_inline_ts = raw_segments.iter().find_map(|(ts, _)| *ts).unwrap_or(0);
    let mut words: Vec<LyricWord> = Vec::new();

    for idx in 0..raw_segments.len() {
        let (ts_opt, ref seg_text) = raw_segments[idx];
        let collapsed = collapse_spaces(seg_text);
        let next_ts = raw_segments.get(idx + 1).and_then(|(ts, _)| *ts);

        if collapsed.trim().is_empty() {
            // Preserve whitespace separator if a tag bracketed only spaces between words.
            if !collapsed.is_empty()
                && let Some(last) = words.last_mut()
                && !last.text.ends_with(' ')
            {
                last.text.push(' ');
            }
            if let Some(last) = words.last_mut()
                && last.end_ms.is_none()
            {
                last.end_ms = ts_opt.or(next_ts);
            }
            continue;
        }

        let text = if words.is_empty() {
            collapsed.trim_start().to_owned()
        } else {
            collapsed
        };

        let start_ms = ts_opt.unwrap_or_else(|| fallback_start_ms.unwrap_or(first_inline_ts));
        let end_ms = next_ts;

        words.push(LyricWord {
            start_ms,
            end_ms,
            text,
        });
    }

    if let Some(last) = words.last_mut() {
        let trimmed_end = last.text.trim_end().to_owned();
        last.text = trimmed_end;
    }
    words.retain(|w| !w.text.is_empty());

    let plain_text = words
        .iter()
        .map(|w| w.text.as_str())
        .collect::<String>()
        .trim()
        .to_owned();

    (plain_text, words)
}

/// Parses `.lrc` and Enhanced LRC synced lyrics or plain multi-line unsynced text.
#[must_use]
pub fn parse_lyrics(raw_text: &str, source_label: &str) -> Option<ParsedLyrics> {
    let cleaned = raw_text.strip_prefix('\u{FEFF}').unwrap_or(raw_text);
    if cleaned.trim().is_empty() {
        return None;
    }

    let mut offset_ms: i64 = 0;
    let mut synced_entries = Vec::new();
    let mut unsynced_lines = Vec::new();

    for raw_line in cleaned.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            continue;
        }

        if let Some(parsed_offset) = parse_offset_line(trimmed) {
            offset_ms = parsed_offset;
            continue;
        }

        if is_metadata_tag_line(trimmed) {
            continue;
        }

        let (timestamps, raw_body) = extract_timestamps_and_text(trimmed);
        let (after_prefix, voice, is_background) = strip_voice_and_bg_prefix(&raw_body);
        let normalized_body = strip_inline_bg_wrappers(after_prefix);

        if timestamps.is_empty() {
            let (plain_text, words) = parse_enhanced_words(&normalized_body, offset_ms, None);
            if let Some(first_word) = words.first() {
                synced_entries.push(LyricLine {
                    timestamp_ms: first_word.start_ms,
                    text: plain_text,
                    words,
                    voice,
                    is_background,
                });
            } else if !plain_text.is_empty() {
                unsynced_lines.push((plain_text, voice, is_background));
            }
        } else {
            let single_ts_shift = timestamps.first().map(|&ts| shift_timestamp(ts, offset_ms));
            let (plain_text, words) =
                parse_enhanced_words(&normalized_body, offset_ms, single_ts_shift);
            if !plain_text.is_empty() {
                let first_shifted = single_ts_shift.unwrap_or(0);
                for ts in timestamps {
                    let shifted = shift_timestamp(ts, offset_ms);
                    let shifted_words = if shifted == first_shifted {
                        words.clone()
                    } else if shifted > first_shifted {
                        let delta = shifted - first_shifted;
                        words
                            .iter()
                            .map(|w| LyricWord {
                                start_ms: w.start_ms.saturating_add(delta),
                                end_ms: w.end_ms.map(|e| e.saturating_add(delta)),
                                text: w.text.clone(),
                            })
                            .collect()
                    } else {
                        let delta = first_shifted - shifted;
                        words
                            .iter()
                            .map(|w| LyricWord {
                                start_ms: w.start_ms.saturating_sub(delta),
                                end_ms: w.end_ms.map(|e| e.saturating_sub(delta)),
                                text: w.text.clone(),
                            })
                            .collect()
                    };
                    synced_entries.push(LyricLine {
                        timestamp_ms: shifted,
                        text: plain_text.clone(),
                        words: shifted_words,
                        voice: voice.clone(),
                        is_background,
                    });
                }
            }
        }
    }

    if !synced_entries.is_empty() {
        synced_entries.sort_by_key(|line| line.timestamp_ms);
        return Some(ParsedLyrics {
            lines: synced_entries,
            is_synced: true,
            source_label: source_label.to_owned(),
        });
    }

    if unsynced_lines.is_empty() {
        return None;
    }

    Some(ParsedLyrics {
        lines: unsynced_lines
            .into_iter()
            .map(|(text, voice, is_background)| LyricLine {
                timestamp_ms: 0,
                text,
                words: Vec::new(),
                voice,
                is_background,
            })
            .collect(),
        is_synced: false,
        source_label: source_label.to_owned(),
    })
}

/// Finds the active synced lyric index at `position_ms`, or `None` before the first line.
#[must_use]
pub fn active_line_index_at(lines: &[LyricLine], position_ms: u64) -> Option<usize> {
    if lines.is_empty() {
        return None;
    }
    let count_not_after = lines.partition_point(|line| line.timestamp_ms <= position_ms);
    count_not_after.checked_sub(1)
}
