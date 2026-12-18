"use strict";

const POLL_INTERVAL_MS = 500;
const PROGRESS_INTERVAL_MS = 250;
const LYRICS_INTERVAL_MS = 50;
/** Keeps the widget on screen through the short gap between two songs. */
const HIDE_DELAY_MS = 1500;
const COVER_TIMEOUT_MS = 1000;
const CHANGE_DURATION_MS = 160;
const SCROLL_SPEED_REM_PER_SECOND = 3;
const SCROLL_HOLD_SECONDS = 3;
/** Shows each lyric slightly early, as the app does, so viewers can read it as it is sung. */
const LYRIC_LEAD_MS = 120;
/** The text colors in overlay.css, for a dark and a light panel. */
const LIGHT_TEXT = [242, 240, 245];
const DARK_TEXT = [28, 25, 34];

const root = document.documentElement;
const [style, isPreview] = (() => {
  const parts = location.pathname.split("/").filter(Boolean);
  return [parts.at(-1), parts[0] === "preview"];
})();

root.dataset.style = style;
root.classList.toggle("is-preview", isPreview);

const stage = document.getElementById("stage");
stage.append(document.getElementById(style).content.cloneNode(true));
stage.querySelector("[data-art]")?.replaceWith(document.getElementById("art").content.cloneNode(true));

const widget = stage.querySelector(".widget");
const art = stage.querySelector(".art");
const title = stage.querySelector("[data-title]");
const artist = stage.querySelector("[data-artist]");
const elapsed = stage.querySelector("[data-elapsed]");
const total = stage.querySelector("[data-total]");
const scrollers = [...stage.querySelectorAll("[data-scroller]")];
const lyricLine = stage.querySelector("[data-line]");
const upcomingLine = stage.querySelector("[data-upcoming]");
const isLyrics = lyricLine !== null;

const PREVIEW_PLACEHOLDER = {
  track: null,
  playing: false,
  title: "Nothing is playing",
  artist: "Play a song in Lunaria Eclipse",
  cover: null,
  accent: "",
  position_ms: 0,
  duration_ms: 0,
  speed: 1,
  next: null,
};
const NO_LYRICS = { track: null, lines: [] };

let shownLook = "";
let shownSong = null;
let shownCover = null;
let clock = { position: 0, duration: 0, speed: 1, playing: false, at: 0 };
let hideTimer = 0;
let loadedLyrics = NO_LYRICS;
/** The lyrics on screen. They change together with the clock, so lines never mix between songs. */
let lyrics = NO_LYRICS;
/** Shown before the first line is sung. */
let intro = { text: "", upcoming: "" };
let shownLine = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function setText(element, text) {
  if (element && element.textContent !== text) element.textContent = text;
}

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = (value) => String(value).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}`
    : `${minutes}:${pad(seconds % 60)}`;
}

/** Loads the new cover before it is shown, so the old one never flashes next to the new title. */
async function loadCover(url) {
  if (!url) return null;
  const image = new Image();
  image.alt = "";
  image.src = url;
  const loaded = image.decode().then(() => image, () => null);
  return Promise.race([loaded, sleep(COVER_TIMEOUT_MS).then(() => null)]);
}

/** Scrolls a line that does not fit: hold, move to the end, hold, move back. */
function updateScrolling(targets) {
  const rem = parseFloat(getComputedStyle(root).fontSize);
  for (const scroller of targets) {
    const line = scroller.firstElementChild;
    for (const element of [scroller, line]) {
      element.getAnimations().forEach((animation) => animation.cancel());
    }
    const hiddenWidth = line.offsetWidth - scroller.clientWidth;
    if (hiddenWidth <= 1) continue;

    const move = hiddenWidth / rem / SCROLL_SPEED_REM_PER_SECOND;
    const duration = (SCROLL_HOLD_SECONDS + move) * 2;
    const stops = [0, SCROLL_HOLD_SECONDS, SCROLL_HOLD_SECONDS + move, SCROLL_HOLD_SECONDS * 2 + move, duration]
      .map((seconds) => seconds / duration);
    const timing = { duration: duration * 1000, iterations: Infinity };
    const atStart = "translateX(0)";
    const atEnd = `translateX(${-hiddenWidth}px)`;
    const fade = `${2 * rem}px`;
    line.animate({ transform: [atStart, atStart, atEnd, atEnd, atStart], offset: stops }, timing);
    scroller.animate(
      {
        "--fade-start": ["0px", "0px", fade, fade, "0px"],
        "--fade-end": [fade, fade, "0px", "0px", fade],
        offset: stops,
      },
      timing,
    );
  }
}

function currentPosition() {
  let position = clock.position;
  if (clock.playing) position += (performance.now() - clock.at) * clock.speed;
  return clock.duration > 0 ? Math.min(position, clock.duration) : position;
}

function updateProgress() {
  const position = currentPosition();
  root.style.setProperty("--progress", clock.duration > 0 ? (position / clock.duration).toFixed(4) : "0");
  setText(elapsed, formatTime(position));
  setText(total, formatTime(clock.duration));
}

function applyLook(look) {
  const key = JSON.stringify(look);
  if (key === shownLook) return;
  shownLook = key;
  const { rgb, is_light: isLight } = look.panel;
  const text = isLight ? DARK_TEXT : LIGHT_TEXT;
  // Muted text and the cover placeholder sit between the panel and the text, so they suit any
  // panel color.
  const towardText = (amount) =>
    `rgb(${rgb.map((channel, i) => Math.round(channel + (text[i] - channel) * amount)).join(" ")})`;
  root.classList.toggle("is-light", isLight);
  root.style.setProperty("--panel-rgb", rgb.join(" "));
  root.style.setProperty("--muted", towardText(0.7));
  root.style.setProperty("--surface", towardText(0.09));
  root.classList.toggle("no-cover", !look.show_cover);
  root.classList.toggle("no-progress", !look.show_progress);
  root.style.setProperty("--panel-opacity", look.panel_opacity / 100);
  updateScrolling(scrollers);
}

function applyPlayback(state, receivedAt) {
  clock = {
    position: state.position_ms,
    duration: state.duration_ms,
    speed: state.speed,
    playing: state.playing,
    at: receivedAt,
  };
  if (state.accent) root.style.setProperty("--accent", state.accent);
  widget.classList.toggle("is-playing", state.playing);
  widget.classList.toggle("is-endless", state.duration_ms === 0);
  updateProgress();
}

async function showSong(state, look) {
  const song = JSON.stringify([state.track, state.title, state.artist]);
  const isNewSong = song !== shownSong;
  const isNewCover = state.cover !== shownCover;
  const isVisible = widget.classList.contains("is-visible");
  const artistText = state.next
    ? `Next: ${[state.next.title, state.next.artist].filter(Boolean).join(" · ")}`
    : state.artist;
  const image = isNewCover ? await loadCover(state.cover) : null;
  // A cover that fails to load is tried again on every poll, without redrawing the widget.
  if (isNewSong || (isNewCover && (image || !state.cover))) {
    if (isVisible) {
      widget.classList.add("is-changing");
      await sleep(CHANGE_DURATION_MS);
    }
    // A panel colored by the cover changes while the text is hidden.
    if (look) applyLook(look);
    setText(title, state.title);
    setText(artist, artistText);
    if (isNewCover) {
      art.querySelector("img")?.remove();
      if (image) art.append(image);
      shownCover = image ? state.cover : null;
    }
    shownSong = song;
    updateScrolling(scrollers);
    widget.classList.remove("is-changing");
  } else if (artist.textContent !== artistText) {
    const line = artist.closest("[data-scroller]");
    if (isVisible) {
      line.classList.add("is-changing");
      await sleep(CHANGE_DURATION_MS);
    }
    setText(artist, artistText);
    updateScrolling([line]);
    line.classList.remove("is-changing");
  }
  if (look) applyLook(look);
}

async function fetchJson(url) {
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Returns null when the lyrics are not ready yet or belong to a song that has just changed. */
async function loadLyrics(track) {
  if (track !== loadedLyrics.track) loadedLyrics = (await fetchJson("/lyrics.json")) ?? NO_LYRICS;
  return track === loadedLyrics.track ? loadedLyrics : null;
}

function showLyrics(state, loaded) {
  const isNewIntro = intro.text !== state.title || intro.upcoming !== state.artist;
  if (loaded === lyrics && !isNewIntro) return;
  lyrics = loaded;
  intro = { text: state.title, upcoming: state.artist };
  shownLine = null;
}

function drawLine(index) {
  const line = lyrics.lines[index];
  if (line?.words.length) {
    lyricLine.replaceChildren(
      ...line.words.map((word) => {
        const span = document.createElement("span");
        span.className = "word";
        span.textContent = word.text;
        return span;
      }),
    );
  } else {
    lyricLine.textContent = line ? line.text : intro.text;
  }
  upcomingLine.textContent = line ? (lyrics.lines[index + 1]?.text ?? "") : intro.upcoming;

  lyricLine.classList.remove("is-long");
  const lineHeight = parseFloat(getComputedStyle(lyricLine).lineHeight);
  lyricLine.classList.toggle("is-long", lyricLine.offsetHeight > lineHeight * 2.5);
  for (const element of [lyricLine, upcomingLine]) {
    element.animate(
      { opacity: [0, 1], transform: ["translateY(0.6rem)", "none"] },
      { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
  }
}

function updateLyrics() {
  const position = currentPosition() + LYRIC_LEAD_MS;
  const index = lyrics.lines.findLastIndex((line) => line.at <= position);
  if (index !== shownLine) {
    shownLine = index;
    drawLine(index);
  }
  lyrics.lines[index]?.words.forEach((word, i) => {
    lyricLine.children[i].classList.toggle("is-sung", word.at <= position);
  });
}

function hide() {
  widget.classList.remove("is-visible", "is-playing");
  clock.playing = false;
}

function hideSoon() {
  if (hideTimer) return;
  hideTimer = setTimeout(hide, HIDE_DELAY_MS);
}

async function update(state, receivedAt) {
  let shown = state?.visible ? state : null;
  if (!shown && !isPreview) {
    // The look stays as it is, so the panel keeps the song's color while it fades out.
    hideSoon();
    return;
  }
  clearTimeout(hideTimer);
  hideTimer = 0;
  shown ??= PREVIEW_PLACEHOLDER;
  const look = state?.look ?? null;

  if (isLyrics) {
    const loaded = shown.track === null ? NO_LYRICS : await loadLyrics(shown.track);
    if (!loaded) return; // The next poll tries again.
    if (loaded.lines.length === 0) {
      if (!isPreview) {
        hide();
        return;
      }
      if (shown.track !== null) {
        shown = { ...shown, title: "No synced lyrics", artist: "Add an .lrc file next to this song" };
      }
    }
    if (look) applyLook(look);
    showLyrics(shown, loaded);
  } else {
    if (shown.resting && !isPreview) {
      hide();
      return;
    }
    await showSong(shown, look);
  }
  applyPlayback(shown, receivedAt);
  widget.classList.add("is-visible");
}

async function poll() {
  try {
    // Without a state, Lunaria is closed or the overlay is off. Polling goes on, so the widget
    // returns with it.
    const state = await fetchJson(isPreview ? "/state.json?preview" : "/state.json");
    await update(state, performance.now());
  } finally {
    setTimeout(poll, POLL_INTERVAL_MS);
  }
}

if (isLyrics) {
  setInterval(updateLyrics, LYRICS_INTERVAL_MS);
} else {
  setInterval(updateProgress, PROGRESS_INTERVAL_MS);
  addEventListener("resize", () => updateScrolling(scrollers));
  document.fonts.ready.then(() => updateScrolling(scrollers));
}
poll();
