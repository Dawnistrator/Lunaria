export type Locale = "en" | "id";

export interface SignalStage {
  id: string;
  step: string;
  label: string;
  spec: string;
  detail: string;
}

export interface TrackItem {
  id: "now-playing" | "home" | "library" | "equalizer" | "auto";
  title: string;
  tag: string;
  detail: string;
  specs: string[];
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface AndroidEditionCopy {
  id: "standard" | "eclipse" | "classic";
  name: string;
  badge: string;
  iconColorLabel: string;
  packageId: string;
  gradleCmd: string;
  summary: string;
}

export interface WindowsEditionCopy {
  id: "standard" | "eclipse";
  name: string;
  badge: string;
  iconColorLabel: string;
  stackLabel: string;
  buildCmd: string;
  summary: string;
}

export interface EditionShot {
  src: string;
  label: string;
  alt: string;
  width: number;
  height: number;
}

export interface EditionGuideItem {
  id: "standard" | "eclipse" | "classic";
  name: string;
  minOs: string;
  stack: string;
  look: string;
  bestFor: string;
  highlights: string[];
  shots: EditionShot[];
}

const phoneShot = (file: string, label: string, alt: string): EditionShot => ({
  src: `/screenshots/editions/${file}.webp`,
  label,
  alt,
  width: 720,
  height: 1504,
});

const desktopShot = (file: string, label: string, alt: string): EditionShot => ({
  src: `/screenshots/editions/${file}.webp`,
  label,
  alt,
  width: 1600,
  height: 860,
});

const en = {
  skipToContent: "Skip to main content",
  nav: {
    primaryNavLabel: "Primary",
    stripLeft: "LUN-001 · Offline hi-res music player · Android & Windows",
    stripRight: "Liner notes · {tag} · GPL-3.0",
    signalPath: "Signal path",
    features: "Features",
    privacy: "Privacy",
    editions: "Editions",
    download: "Download",
    faq: "FAQ",
    downloadCta: "Download APK",
    menuOpen: "Menu",
    menuClose: "Close",
    themeToLight: "Switch to light theme",
    themeToDark: "Switch to dark theme",
    languageLabel: "Switch language",
    langNames: {
      en: "English",
      id: "Bahasa Indonesia",
    },
  },
  hero: {
    kicker: "Side A · Track 00 · Intro",
    headline: "Your local music, played",
    headlineAccent: "bit for bit",
    bubble: "No accounts. No tracking. Just your files.",
    subheadline:
      "An offline music player for Android and Windows. It plays your FLAC, WAV, ALAC, and MP3 library through a 32-bit float DSP chain and sends bit-perfect output to USB DACs.",
    primaryCta: "Download Lunaria v1.1.0",
    secondaryCta: "View source on GitHub",
    proofLine: "Android 6.0+ (3 editions) · Windows 10/11 · No accounts or telemetry · GPL-3.0 open source",
  },
  signal: {
    sectionLabel: "Track 01 · Honest audio routing",
    modeLabel: "Audio mode",
    heading: "See every step between your file and your output device",
    lead: "Lunaria builds its audio chain inside ExoPlayer and AudioFlinger. Switch modes to see what happens to your file in each one.",
    modes: {
      dsp: {
        tabLabel: "DSP 32-bit Float",
        summary: "End-to-end 32-bit PCM float chain keeping EQ, ReplayGain, and variable speed clean.",
        shout: "32-bit float",
        bubble: "Float headroom all the way to the output.",
        stages: [
          {
            id: "source",
            step: "01",
            label: "Source file",
            spec: "FLAC · WAV · ALAC · MP3 · APE · OPUS",
            detail: "Reads local tracks directly from Android MediaStore and parses VORBIS, ID3v2, and R128 ReplayGain tags even past large embedded artwork.",
          },
          {
            id: "decoder",
            step: "02",
            label: "Decoder",
            spec: "MediaCodec / NextLib FFmpeg 1.11.1",
            detail: "Uses platform hardware decoders when available and bundles NextLib FFmpeg so FLAC, ALAC, APE, WavPack, and WMA play smoothly down to Android 6.0.",
          },
          {
            id: "processor",
            step: "03",
            label: "DSP float chain",
            spec: "32-bit PCM Float · RBJ Biquad + Sonic",
            detail: "LunariaAudioProcessorChain runs lock-free 10-band EQ, AutoEQ import, ReplayGain headroom, L/R balance, mono downmix, and SonicAudioProcessor speed control (0.5x to 2.0x) all in 32-bit float.",
          },
          {
            id: "output",
            step: "04",
            label: "AudioTrack output",
            spec: "PCM_FLOAT · TWS Auto-EQ · Crossfade",
            detail: "Outputs true 32-bit float PCM through AudioTrack for 24-bit Bluetooth LDAC headroom, wired headsets, speakers, and USB DACs, with per-device Bluetooth Auto-EQ switching and equal-power crossfade.",
          },
        ] as SignalStage[],
      },
      purist: {
        tabLabel: "Purist Bit-Perfect",
        summary: "Direct native sample rate and bit depth handoff for USB DACs and Android 13+ mixers.",
        shout: "Zero DSP",
        bubble: "Bit-perfect, straight to the DAC.",
        stages: [
          {
            id: "source",
            step: "01",
            label: "Source file",
            spec: "Hi-Res FLAC / WAV / ALAC",
            detail: "Preserves original sample rates and bit depths without software mixing or normalization altered on disk.",
          },
          {
            id: "decoder",
            step: "02",
            label: "Decoder",
            spec: "Direct native PCM stream",
            detail: "Decodes straight to native PCM frame cadence for lossless files without intermediate float EQ stages.",
          },
          {
            id: "processor",
            step: "03",
            label: "Bypass mixer",
            spec: "Zero software DSP processing",
            detail: "Requests Android Direct PCM (API 33+) or Bit-Perfect USB routing (API 34+) and suspends playback automatically if a USB DAC is unplugged.",
          },
          {
            id: "output",
            step: "04",
            label: "USB-C DAC / Wired",
            spec: "Native hardware sample clock",
            detail: "Reports exact hardware format, sample rate, and routing status directly inside the Now Playing Audio Signal Path sheet.",
          },
        ] as SignalStage[],
      },
    },
  },
  capabilities: {
    sectionLabel: "Tracks 02 – 06 · Features",
    heading: "What's on the record",
    lead: "Built for folders of files you own, not streaming feeds.",
    tracks: [
      {
        id: "now-playing",
        title: "Adaptive Now Playing",
        tag: "Cover-tinted",
        detail:
          "Extracts tonal Material 3 palettes directly from each album cover, shows a live Canvas wavy seekbar while playing, and keeps quick access to lyrics, 10-band EQ, sleep timer, playback speed, queue, and signal diagnostics.",
        specs: ["Dynamic artwork seed extraction", "0.5x to 2.0x speed control", "Audio Signal Path sheet"],
      },
      {
        id: "home",
        title: "Library overview & smart lists",
        tag: "On-device stats",
        detail:
          "Launches straight into your scanned local collection with quick shuffle, local Listening Insights stored exclusively in Room on your device, Album Spotlight, and automatic Smart Playlists.",
        specs: ["Room local play history", "Forgotten Gems & Hi-Res picks", "Floating persistent mini-player"],
      },
      {
        id: "library",
        title: "Folders, tags & virtual CUE",
        tag: "In-file edits",
        detail:
          "Browse by songs, albums, artists, folders, or playlists. Edit FLAC, MP3, and MP4/M4A metadata tags and album art directly inside the files with Android 11+ MediaStore write consent, or split single-file .cue rips virtually.",
        specs: ["Pure-Kotlin FLAC / ID3v2 / MP4 writer", "M3U8 import & export", "Folder whitelist / blacklist"],
      },
      {
        id: "equalizer",
        title: "10-band EQ, AutoEQ & mix",
        tag: "32-bit float",
        detail:
          "Fine-tune playback with lock-free RBJ biquad filters, built-in headphone/speaker presets, parametric AutoEQ .txt profile imports, ReplayGain Track/Album preamp, L/R channel balance, mono downmix, and crossfade.",
        specs: ["32-bit float headroom", "AutoEQ .txt parser", "Zero-drop live updates"],
      },
      {
        id: "auto",
        title: "Android Auto & home widget",
        tag: "Media3 · Glance",
        detail:
          "Includes MediaLibraryService browsing for cars plus a Jetpack Glance widget synced to active playback state.",
        specs: ["MediaLibraryService for Android Auto", "Jetpack Glance home widget"],
      },
    ] as TrackItem[],
  },
  editions: {
    sectionLabel: "Five pressings, one engine",
    heading: "Which Lunaria fits your device?",
    lead: "Every edition plays your files through the same offline audio engine. They differ in how they look, which devices they run on, and the extras around playback.",
    tabs: { android: "Android", windows: "Windows" },
    bestForLabel: "Best for",
    downloadCta: "Download {name}",
    sharedNote: {
      android: "Each edition has its own package ID, so you can install all three side by side and keep the one you like.",
      windows: "Both editions read the same library database, so you can switch between them without scanning again.",
    },
    android: [
      {
        id: "standard",
        name: "Lunaria",
        minOs: "Android 8.0+",
        stack: "com.lunaria.music",
        look: "Material 3 Expressive. The colors follow the cover of the song that is playing.",
        bestFor: "Recent phones, when you want every feature.",
        highlights: [
          "Home screen widget and Android Auto",
          "Tag and cover editor that writes into the file itself",
          "Smart playlists, listening stats, and virtual CUE tracks",
        ],
        shots: [
          phoneShot("android-lunaria-now-playing", "Now Playing", "Lunaria Now Playing screen tinted to match the album cover, with lyrics, EQ, timer, speed, and queue buttons"),
          phoneShot("android-lunaria-library", "Library", "Lunaria Library on the Albums tab, a two-column grid of album covers"),
        ],
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        minOs: "Android 7.0+",
        stack: "com.lunaria.music.eclipse",
        look: "Dark glass on black, built without Material 3. Swipe the cover to change songs and pull down to close the player.",
        bestFor: "Bluetooth earbuds and LDAC headphones, or anyone who likes a dark player.",
        highlights: [
          "Keeps an EQ profile for each Bluetooth or wired device and loads it when you connect",
          "10-band EQ with a live frequency curve",
          "Artwork, lyrics, and queue on one player screen",
        ],
        shots: [
          phoneShot("android-eclipse-now-playing", "Now Playing", "Lunaria Eclipse player on a dark red glass background with Artwork, Lyrics, and Queue tabs"),
          phoneShot("android-eclipse-library", "Library", "Lunaria Eclipse Library on the Albums tab, album covers in glass cards"),
        ],
      },
      {
        id: "classic",
        name: "Lunaria Classic",
        minOs: "Android 6.0+",
        stack: "com.lunaria.music.legacy",
        look: "Plain native Android screens: a song list, a folder view, and a simple player.",
        bestFor: "Android 6 and 7 phones, music players (DAPs), and phones with little RAM.",
        highlights: [
          "Classic Android views that stay quick on slow hardware",
          "Album art cache that uses half the memory (RGB_565)",
          "32-bit ARM build (armeabi-v7a) for older devices",
        ],
        shots: [
          phoneShot("android-classic-now-playing", "Now Playing", "Lunaria Classic player with the cover, a flat progress bar, and five playback buttons"),
          phoneShot("android-classic-library", "Songs", "Lunaria Classic song list with codec badges and Songs and Folders tabs"),
        ],
      },
    ] as EditionGuideItem[],
    windows: [
      {
        id: "standard",
        name: "Lunaria",
        minOs: "Windows 10/11",
        stack: "Rust + Slint",
        look: "A compact workspace: sidebar, track list, and a side panel for Now Playing, queue, lyrics, and signal path.",
        bestFor: "Older or low-power PCs, and anyone who wants one small program.",
        highlights: [
          "Native Rust app in a single .exe",
          "Optional software renderer that uses no graphics memory",
          "Media keys, lock screen, and taskbar controls",
        ],
        shots: [
          desktopShot("windows-lunaria", "Home", "Lunaria for Windows: sidebar, Hi-Res track list with smart playlists, and a Now Playing panel on the right"),
        ],
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        minOs: "Windows 10/11",
        stack: "Tauri + React",
        look: "A dark home built around album covers, laid out like a streaming app.",
        bestFor: "People who pick music by album art, and streamers.",
        highlights: [
          "Lyrics synced word by word (Enhanced LRC)",
          "Stream overlay for OBS: card, vinyl, slim bar, or lyrics",
          "Frees its interface memory while it sits in the tray",
        ],
        shots: [
          desktopShot("windows-eclipse", "Home", "Lunaria Eclipse for Windows: a row of album covers, Listen again, and From your library lists"),
        ],
      },
    ] as EditionGuideItem[],
  },
  tagline: {
    lines: ["Music you already own", "deserves a player with no accounts or tracking."],
  },
  privacy: {
    sectionLabel: "Track 07 · Privacy",
    heading: "No accounts, no analytics, no telemetry",
    body: "All three Android editions of Lunaria (Standard, Eclipse, and Classic) declare neither INTERNET nor ACCESS_NETWORK_STATE in AndroidManifest.xml. Lunaria Eclipse for Windows has one optional online feature: it can look up album covers for Discord through MusicBrainz. It is off by default. No edition includes analytics SDKs, crash reporters, or account prompts.",
    verifyLabel: "Verify any release APK yourself with Android Build Tools:",
    verifyCommand: "aapt2 dump permissions Lunaria-v1.1.0-arm64-v8a.apk",
    copyCmd: "Copy command",
    copiedCmd: "Command copied",
    copyFailed: "Clipboard blocked, copy manually",
    policyLink: "Read full privacy notes",
    checklistTitle: "What you can check",
    checklist: [
      "android.permission.INTERNET (never declared on Android)",
      "android.permission.ACCESS_NETWORK_STATE (explicitly removed)",
      "Online cover lookup in Lunaria Eclipse for Windows (off by default)",
    ],
  },
  download: {
    sectionLabel: "Credits & download",
    heading: "Download Lunaria for Android",
    lead: "Pick your preferred Android edition first, then download the APK signed with the Dawn Studio release key, checked with aapt2 for internet permissions, and paired with SHA-256 checksums.",
    creditsLabel: "Release credits",
    credits: [
      { term: "APK signing", value: "Dawn Studio release key" },
      { term: "Permissions check", value: "aapt2 dump permissions" },
      { term: "Checksums", value: "SHA-256 next to each file" },
      { term: "Accounts", value: "None" },
      { term: "License", value: "GPL-3.0" },
    ],
    checkLatest: "Check latest release",
    checkingLatest: "Checking GitHub...",
    sourceLive: "Synced with GitHub Releases",
    sourceFallback: "Showing bundled v1.1.0 release record",
    retryHint: "Could not reach GitHub API right now. Cached release assets remain ready below.",
    editionsLabel: "Step 1: Choose Android edition",
    sideBySideNote: "All three editions share the same offline 32-bit float engine and have distinct package IDs, so you can install them side by side without conflict.",
    archLabel: "Step 2: Choose APK architecture",
    recommendedBadge: "Recommended",
    downloadApk: "Download",
    viewAllReleases: "View release notes on GitHub",
    fileNameLabel: "Filename",
    sizeLabel: "Size",
    versionLabel: "Version",
    shaLabel: "SHA-256 checksum",
    copySha: "Copy SHA-256",
    copiedSha: "SHA-256 copied",
    copyFailed: "Clipboard blocked, copy manually",
    loadingState: "Loading release metadata from Dawnistrator/Lunaria...",
    emptyState: "No matching APK assets were returned for this release yet.",
    pendingReleaseHeading: "Next GitHub release pending for this edition",
    pendingReleaseBody: "Pre-built signed APKs for this edition publish with the upcoming unified GitHub Release tag. You can check GitHub Releases or compile it directly from source right now.",
    buildLocallyLabel: "Build from source",
    copyBuildCmd: "Copy command",
    copiedBuildCmd: "Command copied",
    editions: [
      {
        id: "standard",
        name: "Lunaria",
        badge: "Android 8.0+ · Full featured",
        iconColorLabel: "Lunar Indigo",
        packageId: "com.lunaria.music",
        gradleCmd: "./gradlew :app:assembleRelease",
        summary: "Material 3 Expressive interface with Glance home widget, Android Auto, In-File Tag Editor, and Virtual CUE splitting.",
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        badge: "Android 7.0+ · Dark Glass",
        iconColorLabel: "Pure Black",
        packageId: "com.lunaria.music.eclipse",
        gradleCmd: "./gradlew :app-modern:assembleRelease",
        summary: "Dark glass interface built on Compose Foundation without Material 3, with a gesture player, 10-band Bode DSP, and per-device TWS/LDAC Auto-EQ.",
      },
      {
        id: "classic",
        name: "Lunaria Classic",
        badge: "Android 6.0+ · Ultra-light",
        iconColorLabel: "Moonlight Silver",
        packageId: "com.lunaria.music.legacy",
        gradleCmd: "./gradlew :app-legacy:assembleRelease",
        summary: "Minimalist native XML Views (RecyclerView), fast folder and song browsing, and low-RAM RGB_565 artwork caching for older phones and DAPs.",
      },
    ] as AndroidEditionCopy[],
    windows: {
      heading: "Lunaria for Windows (x64)",
      badge: "Windows 10/11 · Standard & Eclipse",
      editionsLabel: "Step 1: Choose Windows edition",
      sideBySideNote:
        "Both Windows editions install into separate %LOCALAPPDATA% folders without UAC elevation, share %APPDATA%\\Lunaria\\lunaria.db, and support zero-install portable mode via portable.flag.",
      description:
        "Pick Lunaria (Rust + Slint) or Lunaria Eclipse (Tauri v2 + React 19). Both share WASAPI Shared/Exclusive output, 64-bit f64 RBJ biquad DSP, Lofty atomic tag editing, CUE sheets, and SQLite FTS5.",
      installerLabel: "Download Installer",
      portableLabel: "Download Portable ZIP",
      comingSoonNote:
        "Windows installers and portable packages publish under win-v* tags on GitHub Releases, or build directly from desktop/ or desktop-eclipse/.",
      buildFromSourceCta: "View Windows releases on GitHub",
      pendingEditionHeading: "Next Windows release pending for this edition",
      pendingEditionBody:
        "Pre-built packages for this edition publish with the upcoming win-v1.1.0 GitHub Release tag. You can check GitHub Releases or compile directly from source right now.",
      editions: [
        {
          id: "standard",
          name: "Lunaria",
          badge: "Windows 10/11 x64 · Native Slint",
          iconColorLabel: "Lunar Indigo",
          stackLabel: "Rust + Slint 1.19 + WASAPI",
          buildCmd: "cd desktop; cargo build --release -p lunaria-desktop",
          summary:
            "One native executable with Material 3 styling, Windows SMTC and taskbar controls, an optional 0-VRAM software renderer, and local Named Pipe Discord RPC.",
        },
        {
          id: "eclipse",
          name: "Lunaria Eclipse",
          badge: "Windows 10/11 x64 · Dark Obsidian",
          iconColorLabel: "Pure Black",
          stackLabel: "Tauri v2 + React 19 + WASAPI",
          buildCmd: "cd desktop-eclipse; npm run build; cd src-tauri; cargo build --release",
          summary:
            "Dark glass desktop app that releases its WebView2 interface while it sits in the tray, with Enhanced LRC word sync, a 10-band Bode EQ with per-device Auto-EQ, and Discord RPC.",
        },
      ] as WindowsEditionCopy[],
    },
  },
  faq: {
    sectionLabel: "Bonus tracks · Questions & answers",
    heading: "Technical details before you install",
    items: [
      {
        question: "What is the difference between Lunaria, Lunaria Eclipse, and Lunaria Classic?",
        answer:
          "Lunaria (Lunar Indigo blue icon, Android 8.0+) offers the full Material 3 Expressive feature set including Glance widget, Android Auto, Tag Editor, and CUE splitting. Lunaria Eclipse (Pure Black icon, Android 7.0+) uses a custom dark glass interface built on pure Compose Foundation with zero Material 3 plus per-device Bluetooth TWS/LDAC Auto-EQ. Lunaria Classic (Moonlight Silver icon, Android 6.0+) uses lightweight native XML Views for older phones and DAPs. All three share the same offline 32-bit float engine and install side by side.",
      },
      {
        question: "Which APK file should I download for my phone?",
        answer:
          "Download arm64-v8a for almost every 64-bit Android phone released in the last eight years (the smallest APK download). For older 32-bit Android 6.0+ phones or DAPs running Lunaria Classic, pick armeabi-v7a. Choose universal if you are unsure of your CPU architecture.",
      },
      {
        question: "Does Lunaria connect to the internet?",
        answer:
          "Not on Android: all three editions omit INTERNET and strip ACCESS_NETWORK_STATE, which you can check with aapt2 dump permissions before installing. Lunaria for Windows has no online features. Lunaria Eclipse for Windows goes online only if you turn on album covers for Discord. It then sends the artist and album names of the playing song to MusicBrainz and checks Cover Art Archive for a cover. On Windows, the Discord app loads the activity image from the internet itself.",
      },
      {
        question: "Which audio formats work on older Android versions?",
        answer:
          "Alongside Android platform codecs, Lunaria bundles NextLib FFmpeg 1.11.1-0.19.0 so lossless FLAC, ALAC, APE, WavPack, WMA, AAC, and MP3 files decode cleanly down to Android 6.0 Marshmallow (API 23) with Lunaria Classic, Android 7.0 with Eclipse, and Android 8.0 with Lunaria.",
      },
      {
        question: "What is the difference between DSP 32-bit Float and Purist Bit-Perfect mode?",
        answer:
          "DSP 32-bit Float processes audio inside a custom Media3 AudioProcessorChain in floating-point headroom and outputs true 32-bit float PCM through AudioTrack so 10-band EQ, AutoEQ, Bluetooth LDAC headroom, ReplayGain, L/R balance, mono, playback speed, and crossfade work together cleanly. Purist Bit-Perfect bypasses software EQ and requests Direct PCM (Android 13+) or Bit-Perfect USB DAC output (Android 14+).",
      },
      {
        question: "Does Playback Speed work together with the 32-bit Float Equalizer?",
        answer:
          "Yes. SonicAudioProcessor runs in 32-bit PCM float right after LunariaDspAudioProcessor inside a unified AudioProcessorChain, allowing 0.5x to 2.0x speed adjustment while keeping EQ active and AudioTrack output in PCM_FLOAT.",
      },
      {
        question: "How does in-file tag and album art editing work on modern Android?",
        answer:
          "On Android 11+, Lunaria requests system MediaStore.createWriteRequest permission per modified file and writes FLAC Vorbis comments/pictures, MP3 ID3v2 frames/APIC, or MP4 ilst atoms directly to disk without altering audio frames.",
      },
      {
        question: "Is Lunaria free to inspect and build from source?",
        answer:
          "Yes. Lunaria is released under the GNU GPL-3.0 license, with full source code for Android (14 Gradle modules covering Lunaria, Eclipse, and Classic) and Windows Desktop (desktop/ for Slint and desktop-eclipse/ for Tauri v2) available at Dawnistrator/Lunaria on GitHub.",
      },
    ] as FaqEntry[],
  },
  footer: {
    ctaHeading: "Ready to keep your music collection offline?",
    ctaButton: "Download Lunaria v1.1.0",
    note: "Built for Android (Kotlin, Jetpack Compose, Media3) and Windows (Rust, Slint, Tauri v2, WASAPI). Released under GPL-3.0.",
    backToTop: "Back to top ↑",
    endLabel: "End of side B",
    metaSuffix: "GPL-3.0 open source",
    columns: {
      tracklist: "Tracklist",
      project: "Project",
    },
    links: {
      github: "GitHub repository",
      releases: "Releases",
      privacy: "Privacy policy",
      license: "GPL-3.0 license",
      issues: "Report an issue",
    },
  },
  privacyPage: {
    backHome: "Back to Lunaria home",
    title: "Privacy Policy",
    subtitle: "Your library stays on your device. The only online feature is optional and off by default.",
    updated: "Effective with Android v1.1.0, Windows win-v1.0.0+, and Lunaria Eclipse for Windows 1.3.0",
    sections: [
      {
        heading: "1. Internet Access",
        body: "All three Android editions of Lunaria (Standard, Eclipse, and Classic) omit android.permission.INTERNET and explicitly remove android.permission.ACCESS_NETWORK_STATE in AndroidManifest.xml, so they cannot go online. Lunaria for Windows has no online features. Lunaria Eclipse for Windows has an optional setting, Find album covers online, which is off by default. When you turn it on, Lunaria Eclipse sends the artist and album names of the playing song to MusicBrainz and checks Cover Art Archive for a cover while Discord is connected. These services can see your IP address. Audio, embedded artwork, and file paths are not sent. If you use Discord Rich Presence on Windows, the song details go to the Discord app on your PC, and Discord loads the activity image and shows your activity under its own privacy policy. If you turn on the stream overlay in Lunaria Eclipse for Windows, the playing song, its lyrics, and the next song are served on a local address (127.0.0.1) that only apps on your PC can open.",
      },
      {
        heading: "2. Local Data Storage Only",
        body: "Track metadata, playlists, play counts, queue state, ReplayGain measurements, and equalizer presets remain exclusively inside local app storage on your device (Room database and Preferences DataStore on Android; local SQLite and FTS5 index on Windows). Removing the app clears local storage unless OS backup is enabled by your system settings.",
      },
      {
        heading: "3. Media & Device Permissions",
        body: "Lunaria on Android requests only permissions required for local audio playback: READ_MEDIA_AUDIO (or READ_EXTERNAL_STORAGE on Android 12 and lower) to index music files, FOREGROUND_SERVICE_MEDIA_PLAYBACK and POST_NOTIFICATIONS for background playback controls, and WAKE_LOCK to keep audio uninterrupted while the screen is off. Writing tags on Android 11+ uses explicit per-file MediaStore.createWriteRequest system prompts.",
      },
      {
        heading: "4. Independent Verification",
        body: "You can inspect every published Android APK with Android Build Tools (aapt2 dump permissions), verify the Windows Cargo dependency trees (cargo tree in desktop/ and desktop-eclipse/src-tauri/), or review the full source code on GitHub before installing.",
      },
    ],
  },
  notFound: {
    code: "404",
    title: "Page not found",
    description: "This route does not exist on the Lunaria site. Use the link below to return to the player overview and APK downloads.",
    backHome: "Return to home",
  },
};

export type Copy = typeof en;

const id: Copy = {
  skipToContent: "Langsung ke konten utama",
  nav: {
    primaryNavLabel: "Navigasi utama",
    stripLeft: "LUN-001 · Pemutar musik hi-res offline · Android & Windows",
    stripRight: "Catatan sampul · {tag} · GPL-3.0",
    signalPath: "Jalur sinyal",
    features: "Fitur",
    privacy: "Privasi",
    editions: "Edisi",
    download: "Unduh",
    faq: "FAQ",
    downloadCta: "Unduh APK",
    menuOpen: "Menu",
    menuClose: "Tutup",
    themeToLight: "Ganti ke tema terang",
    themeToDark: "Ganti ke tema gelap",
    languageLabel: "Ganti bahasa",
    langNames: {
      en: "English",
      id: "Bahasa Indonesia",
    },
  },
  hero: {
    kicker: "Sisi A · Trek 00 · Intro",
    headline: "Musik lokal Anda, diputar",
    headlineAccent: "apa adanya",
    bubble: "Tanpa akun. Tanpa pelacakan. Cukup file Anda.",
    subheadline:
      "Pemutar musik offline untuk Android dan Windows. Koleksi FLAC, WAV, ALAC, dan MP3 Anda diputar lewat mesin DSP 32-bit float, dengan output bit-perfect ke USB DAC.",
    primaryCta: "Unduh Lunaria v1.1.0",
    secondaryCta: "Lihat kode di GitHub",
    proofLine: "Android 6.0+ (3 edisi) · Windows 10/11 · Tanpa akun & telemetri · Lisensi GPL-3.0",
  },
  signal: {
    sectionLabel: "Trek 01 · Transparansi jalur audio",
    modeLabel: "Mode audio",
    heading: "Lihat setiap tahap antara file lokal dan perangkat output Anda",
    lead: "Lunaria menyusun jalur audionya di dalam ExoPlayer dan AudioFlinger. Ganti mode untuk melihat apa yang terjadi pada file Anda di tiap mode.",
    modes: {
      dsp: {
        tabLabel: "DSP 32-bit Float",
        summary: "Pipeline 32-bit PCM float dari awal hingga AudioTrack agar EQ, ReplayGain, dan speed tetap presisi.",
        shout: "32-bit float",
        bubble: "Headroom float sampai ke output.",
        stages: [
          {
            id: "source",
            step: "01",
            label: "File sumber",
            spec: "FLAC · WAV · ALAC · MP3 · APE · OPUS",
            detail: "Membaca lagu lokal langsung dari Android MediaStore dan mengurai tag VORBIS, ID3v2, dan R128 ReplayGain meski di balik gambar sampul berukuran besar.",
          },
          {
            id: "decoder",
            step: "02",
            label: "Decoder",
            spec: "MediaCodec / NextLib FFmpeg 1.11.1",
            detail: "Memakai decoder perangkat keras saat tersedia serta NextLib FFmpeg bawaan agar FLAC, ALAC, APE, WavPack, dan WMA diputar mulus hingga Android 6.0.",
          },
          {
            id: "processor",
            step: "03",
            label: "Rantai DSP float",
            spec: "32-bit PCM Float · RBJ Biquad + Sonic",
            detail: "LunariaAudioProcessorChain menjalankan equalizer 10-band, impor AutoEQ, headroom ReplayGain, keseimbangan L/R, downmix mono, dan kecepatan 0.5x hingga 2.0x dalam 32-bit float.",
          },
          {
            id: "output",
            step: "04",
            label: "Output AudioTrack",
            spec: "PCM_FLOAT · TWS Auto-EQ · Crossfade",
            detail: "Mengirim sampel float 32-bit asli ke AudioTrack untuk menjaga headroom Bluetooth LDAC 24-bit, earphone kabel, speaker, serta USB DAC lengkap dengan profil Auto-EQ per perangkat Bluetooth dan crossfade equal-power.",
          },
        ] as SignalStage[],
      },
      purist: {
        tabLabel: "Purist Bit-Perfect",
        summary: "Penyerahan sample rate dan bit depth asli langsung ke USB DAC atau mixer Android 13+.",
        shout: "Tanpa DSP",
        bubble: "Bit-perfect, langsung ke DAC.",
        stages: [
          {
            id: "source",
            step: "01",
            label: "File sumber",
            spec: "Hi-Res FLAC / WAV / ALAC",
            detail: "Mempertahankan sample rate serta bit depth asli file tanpa pemrosesan gain atau resampling perangkat lunak.",
          },
          {
            id: "decoder",
            step: "02",
            label: "Decoder",
            spec: "Aliran PCM asli",
            detail: "Mendekode langsung ke aliran PCM asli tanpa melewati tahap filter float DSP.",
          },
          {
            id: "processor",
            step: "03",
            label: "Lewati mixer",
            spec: "Nol pemrosesan DSP software",
            detail: "Meminta rute Direct PCM (Android 13+) atau Bit-Perfect USB (Android 14+) dan menjeda pemutaran otomatis jika USB DAC dicabut.",
          },
          {
            id: "output",
            step: "04",
            label: "USB-C DAC / Kabel",
            spec: "Clock perangkat keras asli",
            detail: "Menampilkan format, sample rate, dan status perangkat output secara transparan di sheet Audio Signal Path.",
          },
        ] as SignalStage[],
      },
    },
  },
  capabilities: {
    sectionLabel: "Trek 02 – 06 · Fitur",
    heading: "Isi piringan ini",
    lead: "Dibuat untuk folder berisi file milik Anda, bukan feed streaming.",
    tracks: [
      {
        id: "now-playing",
        title: "Now Playing adaptif",
        tag: "Warna sampul",
        detail:
          "Menghasilkan palet warna Material 3 dari sampul album yang sedang diputar, seekbar gelombang Canvas saat audio berjalan, serta akses cepat ke lirik, EQ 10-band, timer tidur, kecepatan putar, antrean, dan diagnostik sinyal.",
        specs: ["Ekstraksi warna sampul album", "Kecepatan putar 0.5x hingga 2.0x", "Sheet Audio Signal Path"],
      },
      {
        id: "home",
        title: "Ringkasan koleksi & smart playlist",
        tag: "Statistik lokal",
        detail:
          "Membuka langsung daftar lagu lokal yang sudah dipindai lengkap dengan tombol acak cepat, Listening Insights yang tersimpan hanya di Room perangkat Anda, Album Spotlight, dan Smart Playlist otomatis.",
        specs: ["Riwayat putar Room lokal", "Koleksi Hi-Res & Forgotten Gems", "Mini-player melayang persisten"],
      },
      {
        id: "library",
        title: "Folder, tag & CUE virtual",
        tag: "Edit di dalam file",
        detail:
          "Telusuri lagu, album, artis, folder, atau playlist. Ubah metadata tag serta sampul album langsung di file FLAC, MP3, dan MP4/M4A memakai izin tulis Android 11+ MediaStore, atau pecah file rip .cue secara virtual.",
        specs: ["Penulis tag FLAC / ID3v2 / MP4", "Impor & ekspor M3U8", "Filter folder whitelist / blacklist"],
      },
      {
        id: "equalizer",
        title: "EQ 10-band, AutoEQ & mix",
        tag: "32-bit float",
        detail:
          "Atur suara secara langsung memakai filter RBJ biquad tanpa putus suara, preset bawaan, impor file parametrik AutoEQ .txt, preamp ReplayGain Track/Album, keseimbangan saluran L/R, audio mono, dan crossfade.",
        specs: ["Headroom 32-bit float", "Parser profil AutoEQ .txt", "Pembaruan DSP real-time"],
      },
      {
        id: "auto",
        title: "Android Auto & widget layar utama",
        tag: "Media3 · Glance",
        detail:
          "Mendukung browsing MediaLibraryService di Android Auto serta widget Jetpack Glance yang tersinkronisasi dengan pemutaran aktif.",
        specs: ["MediaLibraryService untuk Android Auto", "Widget Jetpack Glance"],
      },
    ] as TrackItem[],
  },
  editions: {
    sectionLabel: "Lima edisi, satu mesin audio",
    heading: "Lunaria mana yang cocok untuk perangkat Anda?",
    lead: "Semua edisi memutar file Anda dengan mesin audio offline yang sama. Bedanya ada di tampilan, perangkat yang didukung, dan fitur tambahan di sekitar pemutaran.",
    tabs: { android: "Android", windows: "Windows" },
    bestForLabel: "Cocok untuk",
    downloadCta: "Unduh {name}",
    sharedNote: {
      android: "Tiap edisi punya package ID sendiri, jadi ketiganya bisa dipasang bersamaan. Coba semuanya, lalu simpan yang paling Anda suka.",
      windows: "Kedua edisi membaca database library yang sama, jadi Anda bisa berganti edisi tanpa memindai ulang.",
    },
    android: [
      {
        id: "standard",
        name: "Lunaria",
        minOs: "Android 8.0+",
        stack: "com.lunaria.music",
        look: "Material 3 Expressive. Warnanya mengikuti sampul lagu yang sedang diputar.",
        bestFor: "HP keluaran baru, kalau Anda ingin semua fitur.",
        highlights: [
          "Widget layar utama dan Android Auto",
          "Editor tag dan sampul yang menulis langsung ke dalam file",
          "Smart playlist, statistik dengar, dan trek CUE virtual",
        ],
        shots: [
          phoneShot("android-lunaria-now-playing", "Now Playing", "Layar Now Playing Lunaria dengan warna yang mengikuti sampul album, plus tombol lirik, EQ, timer, kecepatan, dan antrean"),
          phoneShot("android-lunaria-library", "Library", "Library Lunaria di tab Albums, berupa grid sampul album dua kolom"),
        ],
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        minOs: "Android 7.0+",
        stack: "com.lunaria.music.eclipse",
        look: "Kaca gelap di atas hitam, dibuat tanpa Material 3. Geser sampul untuk ganti lagu, tarik ke bawah untuk menutup pemutar.",
        bestFor: "Earbuds Bluetooth dan headphone LDAC, atau siapa pun yang suka pemutar gelap.",
        highlights: [
          "Menyimpan profil EQ untuk tiap perangkat Bluetooth atau kabel, lalu memuatnya saat tersambung",
          "EQ 10-band dengan kurva frekuensi langsung",
          "Sampul, lirik, dan antrean dalam satu layar pemutar",
        ],
        shots: [
          phoneShot("android-eclipse-now-playing", "Now Playing", "Pemutar Lunaria Eclipse di atas latar kaca merah gelap dengan tab Artwork, Lyrics, dan Queue"),
          phoneShot("android-eclipse-library", "Library", "Library Lunaria Eclipse di tab Albums, sampul album di dalam kartu kaca"),
        ],
      },
      {
        id: "classic",
        name: "Lunaria Classic",
        minOs: "Android 6.0+",
        stack: "com.lunaria.music.legacy",
        look: "Tampilan Android native yang sederhana: daftar lagu, tampilan folder, dan pemutar ringkas.",
        bestFor: "HP Android 6 dan 7, pemutar musik (DAP), dan HP dengan RAM kecil.",
        highlights: [
          "Tampilan Android klasik yang tetap cepat di perangkat lambat",
          "Cache sampul album yang hanya memakai setengah memori (RGB_565)",
          "Build ARM 32-bit (armeabi-v7a) untuk perangkat lama",
        ],
        shots: [
          phoneShot("android-classic-now-playing", "Now Playing", "Pemutar Lunaria Classic dengan sampul, progress bar datar, dan lima tombol pemutaran"),
          phoneShot("android-classic-library", "Songs", "Daftar lagu Lunaria Classic dengan label codec serta tab Songs dan Folders"),
        ],
      },
    ] as EditionGuideItem[],
    windows: [
      {
        id: "standard",
        name: "Lunaria",
        minOs: "Windows 10/11",
        stack: "Rust + Slint",
        look: "Ruang kerja ringkas: sidebar, daftar lagu, dan panel samping untuk Now Playing, antrean, lirik, dan jalur sinyal.",
        bestFor: "PC lama atau berdaya rendah, dan siapa pun yang ingin satu program kecil saja.",
        highlights: [
          "Aplikasi Rust native dalam satu file .exe",
          "Renderer software opsional yang tidak memakai memori grafis",
          "Tombol media, layar kunci, dan kontrol taskbar",
        ],
        shots: [
          desktopShot("windows-lunaria", "Home", "Lunaria untuk Windows: sidebar, daftar lagu Hi-Res dengan smart playlist, dan panel Now Playing di kanan"),
        ],
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        minOs: "Windows 10/11",
        stack: "Tauri + React",
        look: "Beranda gelap yang berpusat pada sampul album, ditata seperti aplikasi streaming.",
        bestFor: "Anda yang memilih lagu lewat sampul album, dan para streamer.",
        highlights: [
          "Lirik tersinkron per kata (Enhanced LRC)",
          "Overlay stream untuk OBS: kartu, vinyl, bar tipis, atau lirik",
          "Melepas memori tampilannya selama diam di tray",
        ],
        shots: [
          desktopShot("windows-eclipse", "Home", "Lunaria Eclipse untuk Windows: deretan sampul album, daftar Listen again, dan From your library"),
        ],
      },
    ] as EditionGuideItem[],
  },
  tagline: {
    lines: ["Musik yang sudah Anda miliki", "layak diputar tanpa akun dan tanpa pelacakan."],
  },
  privacy: {
    sectionLabel: "Trek 07 · Privasi",
    heading: "Tanpa akun, analitik, dan telemetri",
    body: "Ketiga edisi Lunaria Android (Standard, Eclipse, dan Classic) tidak mendeklarasikan izin INTERNET dan menghapus ACCESS_NETWORK_STATE secara eksplisit di AndroidManifest.xml. Lunaria Eclipse untuk Windows punya satu fitur online opsional, yaitu mencari sampul album untuk Discord lewat MusicBrainz. Fitur ini mati secara default. Tidak ada SDK analitik, pelapor crash, atau akun login di semua edisi.",
    verifyLabel: "Verifikasi APK rilis mana pun memakai Android Build Tools:",
    verifyCommand: "aapt2 dump permissions Lunaria-v1.1.0-arm64-v8a.apk",
    copyCmd: "Salin perintah",
    copiedCmd: "Perintah disalin",
    copyFailed: "Clipboard diblokir, salin manual",
    policyLink: "Baca catatan privasi lengkap",
    checklistTitle: "Yang bisa Anda periksa",
    checklist: [
      "android.permission.INTERNET (tidak pernah dideklarasikan di Android)",
      "android.permission.ACCESS_NETWORK_STATE (dihapus eksplisit)",
      "Pencarian sampul online di Lunaria Eclipse Windows (mati secara default)",
    ],
  },
  download: {
    sectionLabel: "Kredit & unduhan",
    heading: "Unduh Lunaria untuk Android",
    lead: "Pilih edisi Android yang sesuai dengan perangkat Anda terlebih dahulu, lalu unduh APK bertanda tangan resmi Dawn Studio yang izin internetnya sudah diperiksa dengan aapt2 serta dilengkapi checksum SHA-256.",
    creditsLabel: "Kredit rilis",
    credits: [
      { term: "Tanda tangan APK", value: "Kunci rilis Dawn Studio" },
      { term: "Cek izin", value: "aapt2 dump permissions" },
      { term: "Checksum", value: "SHA-256 di samping tiap file" },
      { term: "Akun", value: "Tidak perlu" },
      { term: "Lisensi", value: "GPL-3.0" },
    ],
    checkLatest: "Periksa rilis terbaru",
    checkingLatest: "Memeriksa GitHub...",
    sourceLive: "Tersinkronisasi dengan GitHub Releases",
    sourceFallback: "Menampilkan arsip data rilis v1.1.0",
    retryHint: "API GitHub belum bisa dijangkau saat ini. Asset rilis tersimpan tetap siap diunduh di bawah.",
    editionsLabel: "Langkah 1: Pilih edisi Android",
    sideBySideNote: "Ketiga edisi memakai mesin audio 32-bit float offline yang sama dengan package ID berbeda, sehingga dapat dipasang berdampingan di satu ponsel tanpa bentrok.",
    archLabel: "Langkah 2: Pilih arsitektur APK",
    recommendedBadge: "Disarankan",
    downloadApk: "Unduh",
    viewAllReleases: "Lihat catatan rilis di GitHub",
    fileNameLabel: "Nama file",
    sizeLabel: "Ukuran",
    versionLabel: "Versi",
    shaLabel: "Checksum SHA-256",
    copySha: "Salin SHA-256",
    copiedSha: "SHA-256 disalin",
    copyFailed: "Clipboard diblokir, salin manual",
    loadingState: "Memuat metadata rilis terbaru dari Dawnistrator/Lunaria...",
    emptyState: "Belum ada asset APK yang tersedia untuk rilis ini.",
    pendingReleaseHeading: "Menunggu rilis GitHub berikutnya untuk edisi ini",
    pendingReleaseBody: "Paket APK resmi untuk edisi ini diterbitkan bersamaan dengan tag GitHub Release berikutnya. Anda dapat memeriksa halaman GitHub Releases atau mengkompilasi langsung dari kode sumber sekarang.",
    buildLocallyLabel: "Kompilasi dari sumber",
    copyBuildCmd: "Salin perintah",
    copiedBuildCmd: "Perintah disalin",
    editions: [
      {
        id: "standard",
        name: "Lunaria",
        badge: "Android 8.0+ · Fitur lengkap",
        iconColorLabel: "Lunar Indigo",
        packageId: "com.lunaria.music",
        gradleCmd: "./gradlew :app:assembleRelease",
        summary: "Antarmuka Material 3 Expressive dengan widget Glance, Android Auto, Editor Tag dalam file, dan pemecah sheet CUE virtual.",
      },
      {
        id: "eclipse",
        name: "Lunaria Eclipse",
        badge: "Android 7.0+ · Dark Glass",
        iconColorLabel: "Pure Black",
        packageId: "com.lunaria.music.eclipse",
        gradleCmd: "./gradlew :app-modern:assembleRelease",
        summary: "Antarmuka dark glass kustom berbasis Compose Foundation (tanpa Material 3), pemutar gestur, DSP 10-band Bode, dan Auto-EQ per perangkat TWS/LDAC.",
      },
      {
        id: "classic",
        name: "Lunaria Classic",
        badge: "Android 6.0+ · Super ringan",
        iconColorLabel: "Moonlight Silver",
        packageId: "com.lunaria.music.legacy",
        gradleCmd: "./gradlew :app-legacy:assembleRelease",
        summary: "Tampilan XML Views minimalis (RecyclerView), navigasi folder serta lagu yang cepat, dan cache sampul RGB_565 hemat RAM untuk ponsel lawas maupun DAP.",
      },
    ] as AndroidEditionCopy[],
    windows: {
      heading: "Lunaria untuk Windows (x64)",
      badge: "Windows 10/11 · Standard & Eclipse",
      editionsLabel: "Langkah 1: Pilih edisi Windows",
      sideBySideNote:
        "Kedua edisi Windows terpasang di folder %LOCALAPPDATA% terpisah tanpa akses admin, berbagi database lokal %APPDATA%\\Lunaria\\lunaria.db, dan mendukung mode portabel melalui portable.flag.",
      description:
        "Pilih Lunaria (Rust + Slint) atau Lunaria Eclipse (Tauri v2 + React 19). Keduanya memakai mesin output WASAPI Shared/Exclusive, DSP 64-bit f64 RBJ biquad, editor tag Lofty, sheet CUE, dan SQLite FTS5.",
      installerLabel: "Unduh Installer",
      portableLabel: "Unduh ZIP Portabel",
      comingSoonNote:
        "Installer dan paket portabel Windows diterbitkan di bawah tag win-v* pada GitHub Releases, atau kompilasi langsung dari folder desktop/ maupun desktop-eclipse/.",
      buildFromSourceCta: "Lihat rilis Windows di GitHub",
      pendingEditionHeading: "Menunggu rilis Windows berikutnya untuk edisi ini",
      pendingEditionBody:
        "Paket biner edisi ini akan diterbitkan bersamaan dengan tag GitHub Release win-v1.1.0. Anda dapat membuka GitHub Releases atau mengkompilasi langsung dari kode sumber sekarang.",
      editions: [
        {
          id: "standard",
          name: "Lunaria",
          badge: "Windows 10/11 x64 · Slint Native",
          iconColorLabel: "Lunar Indigo",
          stackLabel: "Rust + Slint 1.19 + WASAPI",
          buildCmd: "cd desktop; cargo build --release -p lunaria-desktop",
          summary:
            "Satu executable ringan bergaya Material 3 dengan kontrol SMTC & taskbar Windows, opsi perender software 0-VRAM, dan Discord RPC lokal via Named Pipe.",
        },
        {
          id: "eclipse",
          name: "Lunaria Eclipse",
          badge: "Windows 10/11 x64 · Dark Obsidian",
          iconColorLabel: "Pure Black",
          stackLabel: "Tauri v2 + React 19 + WASAPI",
          buildCmd: "cd desktop-eclipse; npm run build; cd src-tauri; cargo build --release",
          summary:
            "Aplikasi desktop dark glass yang melepas antarmuka WebView2 saat berada di tray, dengan sinkronisasi lirik kata demi kata Enhanced LRC, EQ 10-band Bode dengan Auto-EQ per perangkat, dan Discord RPC.",
        },
      ] as WindowsEditionCopy[],
    },
  },
  faq: {
    sectionLabel: "Trek bonus · Tanya & jawab",
    heading: "Detail teknis sebelum Anda memasang",
    items: [
      {
        question: "Apa perbedaan Lunaria, Lunaria Eclipse, dan Lunaria Classic?",
        answer:
          "Lunaria (ikon biru Lunar Indigo, Android 8.0+) menghadirkan fitur penuh Material 3 Expressive seperti widget Glance, Android Auto, Editor Tag, dan Virtual CUE. Lunaria Eclipse (ikon hitam pekat, Android 7.0+) memakai antarmuka dark glass berbasis Compose Foundation tanpa Material 3 serta profil Auto-EQ otomatis per perangkat Bluetooth TWS/LDAC. Lunaria Classic (ikon perak terang, Android 6.0+) memakai XML Views super ringan untuk ponsel lama dan DAP. Ketiganya memakai mesin audio 32-bit float yang sama dan dapat dipasang berdampingan.",
      },
      {
        question: "File APK mana yang sebaiknya saya unduh untuk ponsel saya?",
        answer:
          "Pilih arm64-v8a untuk hampir semua ponsel Android 64-bit keluaran delapan tahun terakhir (ukuran file APK paling ringkas). Untuk ponsel 32-bit Android 6.0+ atau DAP yang memakai Lunaria Classic, pilih armeabi-v7a. Pilih universal jika belum yakin dengan arsitektur CPU perangkat Anda.",
      },
      {
        question: "Apakah Lunaria terhubung ke internet?",
        answer:
          "Di Android tidak: ketiga edisi tidak meminta INTERNET dan menghapus ACCESS_NETWORK_STATE, yang bisa Anda periksa dengan aapt2 dump permissions sebelum memasang. Lunaria untuk Windows tidak punya fitur online. Lunaria Eclipse untuk Windows hanya memakai internet jika Anda menyalakan sampul album untuk Discord. Nama artis dan album dari lagu yang diputar lalu dikirim ke MusicBrainz, dan sampulnya dicek di Cover Art Archive. Di Windows, aplikasi Discord memuat sendiri gambar aktivitas dari internet.",
      },
      {
        question: "Format audio apa saja yang didukung pada Android versi lama?",
        answer:
          "Selain codec bawaan Android, Lunaria menyertakan NextLib FFmpeg 1.11.1-0.19.0 sehingga format lossless FLAC, ALAC, APE, WavPack, WMA, AAC, hingga MP3 dapat diputar mulus hingga Android 6.0 Marshmallow (API 23) pada Lunaria Classic, Android 7.0 pada Eclipse, dan Android 8.0 pada Lunaria.",
      },
      {
        question: "Apa perbedaan mode DSP 32-bit Float dan Purist Bit-Perfect?",
        answer:
          "Mode DSP 32-bit Float memproses suara di dalam AudioProcessorChain 32-bit float dan mengirim PCM_FLOAT 32-bit asli ke AudioTrack agar Equalizer 10-band, AutoEQ, headroom Bluetooth LDAC, ReplayGain, L/R balance, mono, playback speed, dan crossfade berjalan bersamaan. Mode Purist Bit-Perfect melewati EQ software untuk meminta rute Direct PCM (Android 13+) atau Bit-Perfect USB DAC (Android 14+).",
      },
      {
        question: "Apakah Playback Speed tetap berfungsi saat Equalizer 32-bit Float aktif?",
        answer:
          "Ya. SonicAudioProcessor berjalan langsung dalam mode 32-bit PCM float setelah LunariaDspAudioProcessor di dalam AudioProcessorChain yang sama, sehingga pengaturan kecepatan 0.5x sampai 2.0x bekerja mulus tanpa menurunkan output AudioTrack PCM_FLOAT.",
      },
      {
        question: "Bagaimana cara kerja editor tag dan sampul album pada Android 11+?",
        answer:
          "Pada Android 11 ke atas, Lunaria meminta izin tulis sistem MediaStore.createWriteRequest untuk file terkait lalu memperbarui komentar Vorbis FLAC, frame ID3v2 MP3, atau atom ilst MP4 langsung di penyimpanan lokal tanpa mengubah frame audio.",
      },
      {
        question: "Apakah Lunaria gratis dan terbuka kode sumbernya?",
        answer:
          "Ya. Lunaria dirilis di bawah lisensi GNU GPL-3.0 dengan seluruh kode sumber Android (14 modul Gradle mencakup Lunaria, Eclipse, dan Classic) serta Windows Desktop (desktop/ untuk Slint dan desktop-eclipse/ untuk Tauri v2) tersedia terbuka di repositori GitHub Dawnistrator/Lunaria.",
      },
    ] as FaqEntry[],
  },
  footer: {
    ctaHeading: "Siap menjaga koleksi musik Anda tetap offline?",
    ctaButton: "Unduh Lunaria v1.1.0",
    note: "Dibangun untuk Android (Kotlin, Jetpack Compose, Media3) dan Windows (Rust, Slint, Tauri v2, WASAPI). Dirilis di bawah lisensi GPL-3.0.",
    backToTop: "Kembali ke atas ↑",
    endLabel: "Akhir sisi B",
    metaSuffix: "Sumber terbuka GPL-3.0",
    columns: {
      tracklist: "Daftar trek",
      project: "Proyek",
    },
    links: {
      github: "Repositori GitHub",
      releases: "Rilis",
      privacy: "Kebijakan privasi",
      license: "Lisensi GPL-3.0",
      issues: "Laporkan masalah",
    },
  },
  privacyPage: {
    backHome: "Kembali ke beranda Lunaria",
    title: "Kebijakan Privasi",
    subtitle: "Koleksi Anda tetap di perangkat. Satu-satunya fitur online bersifat opsional dan mati secara default.",
    updated: "Berlaku untuk Android v1.1.0, Windows win-v1.0.0+, dan Lunaria Eclipse untuk Windows 1.3.0",
    sections: [
      {
        heading: "1. Akses Internet",
        body: "Ketiga edisi Lunaria di Android (Standard, Eclipse, dan Classic) tidak mendeklarasikan izin android.permission.INTERNET dan menghapus android.permission.ACCESS_NETWORK_STATE di AndroidManifest.xml, sehingga tidak bisa mengakses internet. Lunaria untuk Windows tidak punya fitur online. Lunaria Eclipse untuk Windows punya pengaturan opsional bernama Find album covers online yang mati secara default. Jika dinyalakan, Lunaria Eclipse mengirim nama artis dan album dari lagu yang diputar ke MusicBrainz dan mengecek sampulnya di Cover Art Archive selama Discord terhubung. Kedua layanan itu dapat melihat alamat IP Anda. Audio, sampul di dalam file, dan lokasi file tidak dikirim. Jika Anda memakai Discord Rich Presence di Windows, detail lagu dikirim ke aplikasi Discord di PC Anda, lalu Discord memuat gambar aktivitas dan menampilkan aktivitas Anda sesuai kebijakan privasinya. Jika Anda menyalakan stream overlay di Lunaria Eclipse untuk Windows, lagu yang diputar, liriknya, dan lagu berikutnya ditampilkan lewat alamat lokal (127.0.0.1) yang hanya bisa dibuka oleh aplikasi di PC Anda.",
      },
      {
        heading: "2. Penyimpanan Lokal di Perangkat",
        body: "Metadata lagu, playlist, riwayat putar, status antrean, nilai ReplayGain, dan pengaturan equalizer disimpan seluruhnya di penyimpanan privat aplikasi (database Room & Preferences DataStore di Android; SQLite & indeks FTS5 lokal di Windows).",
      },
      {
        heading: "3. Izin Media & Perangkat",
        body: "Lunaria di Android hanya meminta izin untuk memutar file lokal: READ_MEDIA_AUDIO (atau READ_EXTERNAL_STORAGE pada Android 12 ke bawah) untuk memindai musik, FOREGROUND_SERVICE_MEDIA_PLAYBACK serta POST_NOTIFICATIONS untuk kontrol pemutaran latar belakang, dan WAKE_LOCK agar pemutaran tidak terputus saat layar mati. Penyuntingan tag pada Android 11+ memakai izin sistem eksplisit MediaStore.createWriteRequest per file.",
      },
      {
        heading: "4. Verifikasi Independen",
        body: "Anda dapat memeriksa izin setiap APK rilis dengan Android Build Tools (aapt2 dump permissions), memeriksa pohon dependensi Cargo Windows (cargo tree di desktop/ dan desktop-eclipse/src-tauri/), atau meninjau seluruh kode sumber secara terbuka di GitHub sebelum memasangnya.",
      },
    ],
  },
  notFound: {
    code: "404",
    title: "Halaman tidak ditemukan",
    description: "Rute yang Anda buka tidak tersedia di situs Lunaria. Gunakan tombol di bawah untuk kembali ke halaman utama dan unduhan APK.",
    backHome: "Kembali ke beranda",
  },
};

export const dictionaries: Record<Locale, Copy> = { en, id };
