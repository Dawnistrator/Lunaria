export type Locale = "en" | "id";

export interface SignalStage {
  id: string;
  step: string;
  label: string;
  spec: string;
  detail: string;
}

export interface ScreenItem {
  id: "now-playing" | "home" | "library" | "equalizer";
  label: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  title: string;
  description: string;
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

const en = {
  skipToContent: "Skip to main content",
  nav: {
    primaryNavLabel: "Primary",
    signalPath: "Signal path",
    features: "Features",
    privacy: "Privacy",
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
    headline: "Your local music,\nplayed bit for bit.",
    subheadline:
      "An offline Android player for FLAC, WAV, ALAC, and MP3 libraries with a 32-bit float DSP chain, USB DAC bit-perfect output, and no internet permission.",
    primaryCta: "Download Lunaria v1.1.0",
    secondaryCta: "View source on GitHub",
    proofLine: "Android 6.0+ (3 editions) · Windows 10/11 · No accounts or telemetry · GPL-3.0 open source",
    heroImageAlt: "Lunaria Now Playing screen playing Paradise by Coldplay with album cover colors and seekbar",
  },
  signal: {
    sectionLabel: "Honest audio routing",
    heading: "See every step between your file and your output device.",
    lead: "Most Android music apps resample tracks silently or phone home in the background. Switch modes below to inspect the real audio chain Lunaria builds inside ExoPlayer and AudioFlinger.",
    modes: {
      dsp: {
        tabLabel: "DSP 32-bit Float",
        summary: "End-to-end 32-bit PCM float chain keeping EQ, ReplayGain, and variable speed clean.",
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
    sectionLabel: "Built for owned libraries",
    screenSelectorLabel: "App screen selector",
    heading: "Designed for real local folders, not streaming feeds.",
    lead: "Inspect Lunaria across its four core screens while seeing the engineering modules underneath.",
    screens: [
      {
        id: "now-playing",
        label: "Now Playing",
        src: "/screenshots/now-playing.png",
        alt: "Lunaria Now Playing screen with dynamic artwork colors and symmetrical signal path controls",
        width: 720,
        height: 1507,
        title: "Adaptive Now Playing",
        description:
          "Extracts tonal Material 3 palettes directly from each album cover, shows a live Canvas wavy seekbar while playing, and keeps quick access to lyrics, 10-band EQ, sleep timer, playback speed, queue, and signal diagnostics.",
        specs: ["Dynamic artwork seed extraction", "0.5x to 2.0x speed control", "Audio Signal Path sheet"],
      },
      {
        id: "home",
        label: "Home",
        src: "/screenshots/home.png",
        alt: "Lunaria Home screen showing song stats, smart playlists, album spotlight, and mini player",
        width: 720,
        height: 1507,
        title: "Library Overview & Smart Lists",
        description:
          "Launches straight into your scanned local collection with quick shuffle, local Listening Insights stored exclusively in Room on your device, Album Spotlight, and automatic Smart Playlists.",
        specs: ["Room local play history", "Forgotten Gems & Hi-Res picks", "Floating persistent mini-player"],
      },
      {
        id: "library",
        label: "Library",
        src: "/screenshots/library.png",
        alt: "Lunaria Library Artists tab with expressive Material 3 shape frames",
        width: 720,
        height: 1507,
        title: "Folders, Tags & Virtual CUE",
        description:
          "Browse by songs, albums, artists, folders, or playlists. Edit FLAC, MP3, and MP4/M4A metadata tags and album art directly inside the files with Android 11+ MediaStore write consent, or split single-file .cue rips virtually.",
        specs: ["Pure-Kotlin FLAC / ID3v2 / MP4 writer", "M3U8 import & export", "Folder whitelist / blacklist"],
      },
      {
        id: "equalizer",
        label: "Equalizer & DSP",
        src: "/screenshots/equalizer.png",
        alt: "Lunaria Equalizer and DSP screen displaying 10-band sliders and AutoEQ import",
        width: 720,
        height: 1507,
        title: "10-Band EQ, AutoEQ & Mix Controls",
        description:
          "Fine-tune playback with lock-free RBJ biquad filters, built-in headphone/speaker presets, parametric AutoEQ .txt profile imports, ReplayGain Track/Album preamp, L/R channel balance, mono downmix, and crossfade.",
        specs: ["32-bit float headroom", "AutoEQ .txt parser", "Zero-drop live updates"],
      },
    ] as ScreenItem[],
    pillarsHeading: "Also built in",
    pillars: [
      {
        title: "In-File Tag & Cover Editor",
        detail: "Streaming Kotlin writers modify FLAC Vorbis comments, ID3v2 frames, and MP4 ilst atoms safely with chunk offset shifting.",
      },
      {
        title: "Android Auto & Home Widget",
        detail: "Includes MediaLibraryService browsing for cars plus a Jetpack Glance widget synced to active playback state.",
      },
      {
        title: "Three Android Editions & TWS Auto-EQ",
        detail: "Choose Lunaria (Material 3 Expressive, Android 8.0+), Lunaria Eclipse (Dark Glass on Compose Foundation with zero Material 3 and per-device Bluetooth LDAC Auto-EQ, Android 7.0+), or Lunaria Classic (lightweight XML Views, Android 6.0+).",
      },
    ],
  },
  tagline: {
    lines: ["Music you already own", "deserves a player with no accounts or tracking."],
  },
  privacy: {
    sectionLabel: "Privacy",
    heading: "No accounts, no analytics, no telemetry.",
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
    sectionLabel: "Signed GitHub releases",
    heading: "Download Lunaria for Android.",
    lead: "Pick your preferred Android edition first, then download the APK signed with the Dawn Studio release key, checked with aapt2 for internet permissions, and paired with SHA-256 checksums.",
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
        summary: "Bespoke dark glass UI on pure Compose Foundation (zero Material 3), gesture player, 10-band Bode DSP, and per-device TWS/LDAC Auto-EQ.",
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
            "Single lightweight native executable featuring Material 3 styling, Windows SMTC & taskbar controls, optional 0-VRAM software renderer, and local Named Pipe Discord RPC.",
        },
        {
          id: "eclipse",
          name: "Lunaria Eclipse",
          badge: "Windows 10/11 x64 · Dark Obsidian",
          iconColorLabel: "Pure Black",
          stackLabel: "Tauri v2 + React 19 + WASAPI",
          buildCmd: "cd desktop-eclipse; npm run build; cd src-tauri; cargo build --release",
          summary:
            "Dark glass desktop shell with ephemeral WebView2 tray teardown, Enhanced LRC word sync, 10-band Bode EQ with per-device Auto-EQ, and Discord RPC.",
        },
      ] as WindowsEditionCopy[],
    },
  },
  faq: {
    sectionLabel: "Questions & answers",
    heading: "Technical details before you install.",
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
    metaSuffix: "GPL-3.0 open source",
    columns: {
      product: "Product",
      project: "Project",
      trust: "Privacy & legal",
    },
    links: {
      github: "GitHub Repository",
      releases: "Releases",
      privacy: "Privacy Policy",
      privacyChecks: "Privacy Checks",
      license: "GPL-3.0 License",
      issues: "Report an Issue",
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
    signalPath: "Jalur sinyal",
    features: "Fitur",
    privacy: "Privasi",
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
    headline: "Musik lokal Anda,\ndiputar apa adanya.",
    subheadline:
      "Pemutar musik Android offline untuk koleksi FLAC, WAV, ALAC, dan MP3 dengan mesin DSP 32-bit float, output USB DAC bit-perfect, serta tanpa izin internet.",
    primaryCta: "Unduh Lunaria v1.1.0",
    secondaryCta: "Lihat kode di GitHub",
    proofLine: "Android 6.0+ (3 edisi) · Windows 10/11 · Tanpa akun & telemetri · Lisensi GPL-3.0",
    heroImageAlt: "Tampilan layar Now Playing Lunaria memutar lagu Paradise dari Coldplay dengan warna dinamis sampul album",
  },
  signal: {
    sectionLabel: "Transparansi jalur audio",
    heading: "Lihat setiap tahap antara file lokal dan perangkat output Anda.",
    lead: "Banyak pemutar audio melakukan resampling diam-diam atau mengirim data di latar belakang. Pindah mode di bawah untuk melihat jalur audio nyata yang dijalankan Lunaria di dalam ExoPlayer dan AudioFlinger.",
    modes: {
      dsp: {
        tabLabel: "DSP 32-bit Float",
        summary: "Pipeline 32-bit PCM float dari awal hingga AudioTrack agar EQ, ReplayGain, dan speed tetap presisi.",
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
    sectionLabel: "Dirancang untuk koleksi pribadi",
    screenSelectorLabel: "Pemilih layar aplikasi",
    heading: "Fokus pada folder musik lokal, bukan algoritma streaming.",
    lead: "Jelajahi empat layar utama Lunaria beserta kemampuan teknis di baliknya.",
    screens: [
      {
        id: "now-playing",
        label: "Now Playing",
        src: "/screenshots/now-playing.png",
        alt: "Layar Now Playing Lunaria dengan warna adaptif sampul album dan kontrol sejajar",
        width: 720,
        height: 1507,
        title: "Now Playing Adaptif",
        description:
          "Menghasilkan palet warna Material 3 dari sampul album yang sedang diputar, seekbar gelombang Canvas saat audio berjalan, serta akses cepat ke lirik, EQ 10-band, timer tidur, kecepatan putar, antrean, dan diagnostik sinyal.",
        specs: ["Ekstraksi warna sampul album", "Kecepatan putar 0.5x hingga 2.0x", "Sheet Audio Signal Path"],
      },
      {
        id: "home",
        label: "Home",
        src: "/screenshots/home.png",
        alt: "Layar Home Lunaria menampilkan ringkasan lagu, smart playlist, spotlight album, dan mini player",
        width: 720,
        height: 1507,
        title: "Ringkasan Koleksi & Smart Playlist",
        description:
          "Membuka langsung daftar lagu lokal yang sudah dipindai lengkap dengan tombol acak cepat, Listening Insights yang tersimpan hanya di Room perangkat Anda, Album Spotlight, dan Smart Playlist otomatis.",
        specs: ["Riwayat putar Room lokal", "Koleksi Hi-Res & Forgotten Gems", "Mini-player melayang persisten"],
      },
      {
        id: "library",
        label: "Library",
        src: "/screenshots/library.png",
        alt: "Layar Library tab Artists di Lunaria dengan bingkai avatar Material 3",
        width: 720,
        height: 1507,
        title: "Folder, Editor Tag & Virtual CUE",
        description:
          "Telusuri lagu, album, artis, folder, atau playlist. Ubah metadata tag serta sampul album langsung di file FLAC, MP3, dan MP4/M4A memakai izin tulis Android 11+ MediaStore, atau pecah file rip .cue secara virtual.",
        specs: ["Penulis tag FLAC / ID3v2 / MP4", "Impor & ekspor M3U8", "Filter folder whitelist / blacklist"],
      },
      {
        id: "equalizer",
        label: "Equalizer & DSP",
        src: "/screenshots/equalizer.png",
        alt: "Layar Equalizer dan DSP Lunaria menampilkan slider 10-band dan impor AutoEQ",
        width: 720,
        height: 1507,
        title: "Equalizer 10-Band, AutoEQ & Mix",
        description:
          "Atur suara secara langsung memakai filter RBJ biquad tanpa putus suara, preset bawaan, impor file parametrik AutoEQ .txt, preamp ReplayGain Track/Album, keseimbangan saluran L/R, audio mono, dan crossfade.",
        specs: ["Headroom 32-bit float", "Parser profil AutoEQ .txt", "Pembaruan DSP real-time"],
      },
    ] as ScreenItem[],
    pillarsHeading: "Fitur pelengkap sistem",
    pillars: [
      {
        title: "Editor Tag & Sampul di Dalam File",
        detail: "Ditulis langsung dalam Kotlin untuk komentar Vorbis FLAC, frame ID3v2 MP3, dan atom ilst MP4 dengan pergeseran offset stco/co64.",
      },
      {
        title: "Android Auto & Widget Layar Utama",
        detail: "Mendukung browsing MediaLibraryService di Android Auto serta widget Jetpack Glance yang tersinkronisasi dengan pemutaran aktif.",
      },
      {
        title: "Tiga Edisi Android & TWS Auto-EQ",
        detail: "Tersedia dalam tiga edisi: Lunaria (Material 3 Expressive, Android 8.0+), Lunaria Eclipse (Dark Glass murni Compose Foundation tanpa Material 3 dengan Bluetooth LDAC Auto-EQ per perangkat, Android 7.0+), dan Lunaria Classic (XML Views ringan, Android 6.0+).",
      },
    ],
  },
  tagline: {
    lines: ["Musik yang sudah Anda miliki", "layak diputar tanpa akun dan tanpa pelacakan."],
  },
  privacy: {
    sectionLabel: "Privasi",
    heading: "Tanpa akun, analitik, dan telemetri.",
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
    sectionLabel: "Rilis GitHub bertanda tangan",
    heading: "Unduh Lunaria untuk Android.",
    lead: "Pilih edisi Android yang sesuai dengan perangkat Anda terlebih dahulu, lalu unduh APK bertanda tangan resmi Dawn Studio yang izin internetnya sudah diperiksa dengan aapt2 serta dilengkapi checksum SHA-256.",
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
            "Antarmuka dark glass dengan siklus hidup tray WebView2 epifemer, sinkronisasi lirik kata demi kata Enhanced LRC, EQ 10-band Bode dengan Auto-EQ per perangkat, dan Discord RPC.",
        },
      ] as WindowsEditionCopy[],
    },
  },
  faq: {
    sectionLabel: "Tanya & jawab",
    heading: "Detail teknis sebelum Anda memasang.",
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
    metaSuffix: "Sumber terbuka GPL-3.0",
    columns: {
      product: "Produk",
      project: "Proyek",
      trust: "Privasi & lisensi",
    },
    links: {
      github: "Repositori GitHub",
      releases: "Rilis",
      privacy: "Kebijakan Privasi",
      privacyChecks: "Cek Privasi",
      license: "Lisensi GPL-3.0",
      issues: "Laporkan Masalah",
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
