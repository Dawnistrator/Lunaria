# Lunaria Web Design System

## Direction
- **Product:** Offline Hi-Res Android and Windows music player for local FLAC, WAV, ALAC, and MP3 libraries with a 32-bit float DSP chain, bit-perfect USB DAC output, and no accounts or telemetry.
- **Concept:** Liner notes and manga ink. The page reads like the booklet of a record: a catalog strip, a cover, a tracklist, the pressings, and the credits. The drawing style comes from the mascot: navy ink lines, screentone dots, focus lines, and speech balloons.
- **Character:** Calm and exact, with one playful voice (the mascot). Print, not glass: flat fills, heavy rules, no gradients, no blur except the sticky header.
- **Page order:** booklet strip and masthead, hero as an album cover (Side A, Track 00), signal path as one manga page (Track 01), features as a tracklist (Tracks 02 to 06), tagline, privacy (Track 07), editions as five pressings (LUN-001 to LUN-102), credits and download, FAQ (bonus tracks), and "End of side B" before the halftone footer.
- **Signature:** Lunaria, the mascot: a young woman in two-tone ink, retro 90s anime style, with over-ear headphones, a crescent-and-dot hairpin, and a drawstring hoodie. She is the logo in every edition, on three edition tiles: **Lunar Indigo** (`#32428A`) for Lunaria, **Pure Black** (`#000000`) for Lunaria Eclipse, and **Moonlight Silver** (`#F2F5FC`) for Lunaria Classic.
- **Catalog numbers** (`LUN-001` and so on) are decoration. Android editions are `LUN-001` to `LUN-003`, Windows editions `LUN-101` and `LUN-102`, in the order the dictionary lists them.

## Color Tokens
Two palettes printed on the same booklet. Tokens use `light-dark()`, so the page follows the system scheme. The theme button pins one by setting `data-theme="light"` or `"dark"` on `<html>`; picking the scheme the system already uses clears the pin. Without JavaScript the system scheme still applies.

| Token | Paper (light) | Night (dark) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg` | `#F4F6FC` | `#0D101B` | Page |
| `--surface` | `#FFFFFF` | `#151A2C` | Cards and panels |
| `--surface-raised` | `#E8ECF7` | `#1C2236` | Selected options, code slips |
| `--ink` | `#161E42` | `#E9ECF8` | Rules, panel borders, primary button fill |
| `--on-ink` | `#F4F6FC` | `#0D101B` | Text on `--ink` |
| `--text-primary` | `#161E42` | `#E9ECF8` | Headlines and body |
| `--text-secondary` | `#38406A` | `#B8C0D9` | Supporting prose |
| `--text-muted` | `#555E88` | `#8E97B8` | Catalog lines and captions (5.8:1 and 6.6:1 on `--bg`) |
| `--accent` | `#32428A` | `#9AB0FF` | Italic headline accent, links, check marks |
| `--tone` | `rgba(22,30,66,.22)` | `rgba(233,236,248,.16)` | Screentone and focus lines |

Fixed colors: `--lunar-indigo` `#32428A` (album cover, output panel, Lunaria obi), `--moon` `#F4F6FC`, and speech balloons stay white with `#161E42` ink in both palettes. Obi strips use each edition's tile color: indigo, black, or silver `#DDE3F0` with navy text.

## Typography
- **Display and headings (`--font-serif`):** Newsreader, weight 500, with the optical size axis. Chosen because liner notes are set in a book serif. The hero sets its last phrase in italic accent color ("bit for bit" / "apa adanya"). Headlines carry no trailing period; questions keep their question mark.
- **Body (`--font-sans`):** Geist 400 to 600. Kept from the previous site so UI text and buttons stay familiar.
- **Catalog lines (`--font-mono`):** JetBrains Mono with `tabular-nums`. Needed where characters must line up or be compared: track numbers, specs, file names, `SHA-256` digests, and commands. The `.kicker` class (uppercase, `0.12em` tracking) is the only uppercase tracked style and is reserved for catalog lines: the booklet strip, section kickers, and footer column headings. Labels, links, and credits stay in sentence case.

## Shapes & Lines
- Every section opens with a 3px `--ink` rule (`.rule-top`). Cards are `.ink-card`: square corners, 3px ink border.
- Lists that act like a tracklist or credits use a 2px ink rule on top, 1px rules between rows, and a dotted leader (`.lead-dots`) between label and value.
- Buttons are pills: `.btn-primary` is solid ink, `.btn-secondary` is a 2px ink outline.
- Download options use `.pick`: dashed border when idle, solid border plus a small ink corner tab when selected, so the state never rests on color alone. `.pick-solid` fills short choices (APK architecture) with ink.
- Screenshots keep a 2px ink border and a small radius (8 to 10px); they are the only rounded rectangles besides the pills.
- Component classes live in `@layer components`, so Tailwind utilities on the same element win.

- Arrows only mark direction: `↓` on buttons that jump further down the page to the download section, `↗` on links that leave the site. Other buttons have no arrow.
- The footer is the back cover: the page tracklist (numbered like the navbar) and project links, in sentence case, with 44px targets on touch screens. The halftone wordmark sits in reserved space below them.

## Manga Devices
- `.tone`: dot screentone, colored by `color`. In the signal path panels it fades in toward the bottom with a mask.
- `.burst`: focus lines with a clear center, behind the DSP panel's shout.
- `.speech`: white balloon with a tail; move the tail with `--tail-x` and `--tail-rotate`. Balloons hold real copy (`hero.bubble`, `signal.modes.*.bubble`).
- `.obi-text`: vertical spine text, read bottom to top.
- All four are decorative and hidden in forced colors mode.

## Mascot & Logo
- **Two cuts:** below `48px` (favicon, navbar, edition cards, README tables) use the simplified silhouette, `public/mark*.svg` through `LunariaMark`. From `48px` up use the detailed head-and-shoulders tile, `public/icon*.svg`. The detailed drawing turns to mush at `16px` to `32px`.
- **Page art:** full poses in `public/mascot/` are die-cut stickers (paper, navy ink, navy outline). Senang is on the hero cover, Mendengarkan in the signal path's output panel, Melambai on the download panel edge (from `640px` up), and Mengantuk beside "End of side B". All are decorative: `alt=""` and `aria-hidden`.
- **Source:** every file is traced from the same master drawings, so replace them as a set instead of editing paths by hand.

## Edition Screenshots
- `public/screenshots/editions/` holds real captures for the editions section (`#editions`): Now Playing plus Library (Songs on Classic) for each Android edition, and the home view for each Windows edition.
- Android shots are 720 × 1504 WebP with the status bar and gesture handle cropped off. Windows shots are 1600 × 860 WebP from a maximized 1920 × 1032 window. Use the same song on every Android edition so the differences come from the UI, not the content.

## Motion
- One curve, `cubic-bezier(0.22, 1, 0.36, 1)`, on `transform`, `opacity`, and colors only. The tagline reveals word by word on scroll. Everything honors `prefers-reduced-motion: reduce`.

## Copy Rules
- No em dashes or double hyphens in UI copy, in English or Indonesian. Ranges in catalog lines use an en dash with spaces (`02 – 06`).
- No made-up metrics, testimonials, or hype words. Every number, permission statement, and checksum matches files in the repository or the GitHub Releases API.
- Indonesian copy uses "Anda".
