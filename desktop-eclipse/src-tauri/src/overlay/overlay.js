"use strict";

const POLL_INTERVAL_MS = 500;
const PROGRESS_INTERVAL_MS = 250;
/** Keeps the widget on screen through the short gap between two songs. */
const HIDE_DELAY_MS = 1500;
const COVER_TIMEOUT_MS = 1000;
const CHANGE_DURATION_MS = 160;
const SCROLL_SPEED_REM_PER_SECOND = 3;
const SCROLL_HOLD_SECONDS = 3;

const root = document.documentElement;
const [style, isPreview] = (() => {
  const parts = location.pathname.split("/").filter(Boolean);
  return [parts.at(-1), parts[0] === "preview"];
})();

root.dataset.style = style;
root.classList.toggle("is-preview", isPreview);

const stage = document.getElementById("stage");
stage.append(document.getElementById(style).content.cloneNode(true));
stage.querySelector("[data-art]").replaceWith(document.getElementById("art").content.cloneNode(true));

const widget = stage.querySelector(".widget");
const art = stage.querySelector(".art");
const title = stage.querySelector("[data-title]");
const artist = stage.querySelector("[data-artist]");
const elapsed = stage.querySelector("[data-elapsed]");
const total = stage.querySelector("[data-total]");
const scrollers = [...stage.querySelectorAll("[data-scroller]")];

const PREVIEW_PLACEHOLDER = {
  visible: true,
  playing: false,
  title: "Nothing is playing",
  artist: "Play a song in Lunaria Eclipse",
  cover: null,
  accent: "",
  position_ms: 0,
  duration_ms: 0,
  speed: 1,
};

let shownSong = null;
let shownCover = null;
let clock = { position: 0, duration: 0, speed: 1, playing: false, at: 0 };
let hideTimer = 0;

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
function updateScrolling() {
  const rem = parseFloat(getComputedStyle(root).fontSize);
  for (const scroller of scrollers) {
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

function updateProgress() {
  let position = clock.position;
  if (clock.playing) position += (performance.now() - clock.at) * clock.speed;
  if (clock.duration > 0) position = Math.min(position, clock.duration);
  root.style.setProperty("--progress", clock.duration > 0 ? (position / clock.duration).toFixed(4) : "0");
  setText(elapsed, formatTime(position));
  setText(total, formatTime(clock.duration));
}

function applyPlayback(state) {
  clock = {
    position: state.position_ms,
    duration: state.duration_ms,
    speed: state.speed,
    playing: state.playing,
    at: performance.now(),
  };
  if (state.accent) root.style.setProperty("--accent", state.accent);
  widget.classList.toggle("is-playing", state.playing);
  widget.classList.toggle("is-endless", state.duration_ms === 0);
  updateProgress();
}

async function show(state) {
  clearTimeout(hideTimer);
  hideTimer = 0;

  const song = JSON.stringify([state.title, state.artist]);
  const isNewSong = song !== shownSong;
  const isNewCover = state.cover !== shownCover;
  const image = isNewCover ? await loadCover(state.cover) : null;
  // A cover that fails to load is tried again on every poll, without redrawing the widget.
  if (isNewSong || (isNewCover && (image || !state.cover))) {
    if (widget.classList.contains("is-visible")) {
      widget.classList.add("is-changing");
      await sleep(CHANGE_DURATION_MS);
    }
    setText(title, state.title);
    setText(artist, state.artist);
    if (isNewCover) {
      art.querySelector("img")?.remove();
      if (image) art.append(image);
      shownCover = image ? state.cover : null;
    }
    shownSong = song;
    updateScrolling();
    widget.classList.remove("is-changing");
  }
  applyPlayback(state);
  widget.classList.add("is-visible");
}

function hideSoon() {
  if (hideTimer) return;
  hideTimer = setTimeout(() => {
    widget.classList.remove("is-visible", "is-playing");
    clock.playing = false;
  }, HIDE_DELAY_MS);
}

async function poll() {
  let state = null;
  try {
    const response = await fetch(isPreview ? "/state.json?preview" : "/state.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) state = await response.json();
  } catch {
    // Lunaria is closed or the overlay is off. Keep polling, so the widget returns with it.
  }
  if (state?.visible) await show(state);
  else if (isPreview) await show(PREVIEW_PLACEHOLDER);
  else hideSoon();
  setTimeout(poll, POLL_INTERVAL_MS);
}

setInterval(updateProgress, PROGRESS_INTERVAL_MS);
addEventListener("resize", updateScrolling);
document.fonts.ready.then(updateScrolling);
poll();
