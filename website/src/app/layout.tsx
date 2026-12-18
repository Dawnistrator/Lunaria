import type { Metadata, Viewport } from "next";
import { Geist, JetBrains_Mono, Newsreader } from "next/font/google";
import { Providers } from "@/components/Providers";
import { SkipLink } from "@/components/SkipLink";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
});

// Booklet serif for headlines. Variable weight, with the optical size axis for large display cuts.
const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
});

// Catalog numbers, specs and file names.
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains",
});

const resolvedHost =
  process.env.VERCEL_PROJECT_PRODUCTION_URL ||
  process.env.VERCEL_URL ||
  "lunarias.vercel.app";
const siteUrl = `https://${resolvedHost}`;
const isPreview = process.env.VERCEL_ENV === "preview";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Lunaria: Offline Hi-Res Android & Windows Music Player",
    template: "%s | Lunaria",
  },
  description:
    "An offline Android and Windows player for FLAC, WAV, ALAC, and MP3 libraries with a 32-bit float DSP chain, USB DAC bit-perfect output, and no accounts or telemetry.",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "Lunaria",
    title: "Lunaria: Offline Hi-Res Android & Windows Music Player",
    description:
      "32-bit float DSP equalizer, bit-perfect USB DAC routing, and in-file tag editing for local music libraries, with no accounts or telemetry.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lunaria: Offline Hi-Res Android & Windows Music Player",
    description:
      "Offline Hi-Res music player with 32-bit float DSP and no accounts or telemetry.",
  },
  robots: isPreview
    ? { index: false, follow: false }
    : { index: true, follow: true },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d101b" },
    { media: "(prefers-color-scheme: light)", color: "#f4f6fc" },
  ],
};

// Runs before first paint. A stored theme pins paper or night; without one the page follows
// the system scheme through CSS, so nothing breaks when scripts are off.
const themeInitScript = `
(function() {
  try {
    var t = localStorage.getItem('lunaria-web-theme');
    if (t === 'light' || t === 'dark') {
      document.documentElement.setAttribute('data-theme', t);
    }
    var l = localStorage.getItem('lunaria-web-locale');
    if (l === 'id' || l === 'en') {
      document.documentElement.lang = l;
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <Providers>
          <SkipLink />
          {children}
        </Providers>
      </body>
    </html>
  );
}
