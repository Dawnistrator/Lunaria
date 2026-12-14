import { cache } from "react";

export type AndroidEditionId = "standard" | "eclipse" | "classic";

export interface ApkAsset {
  edition: AndroidEditionId;
  abi: string;
  label: string;
  description: {
    en: string;
    id: string;
  };
  fileName: string;
  sizeBytes: number;
  sizeFormatted: string;
  sha256: string;
  downloadUrl: string;
  recommended?: boolean;
}

export interface DesktopAsset {
  kind: "installer" | "portable";
  label: string;
  fileName: string;
  sizeBytes: number;
  sizeFormatted: string;
  sha256: string;
  downloadUrl: string;
}

export interface ReleaseInfo {
  tagName: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  assets: ApkAsset[];
  editions: Record<AndroidEditionId, ApkAsset[]>;
}

export interface DesktopReleaseInfo {
  tagName: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  assets: DesktopAsset[];
}

export interface ReleaseResult {
  release: ReleaseInfo;
  windowsRelease: DesktopReleaseInfo | null;
  source: "github" | "fallback";
}

export const GITHUB_REPO_URL = "https://github.com/Dawnistrator/Lunaria";
export const GITHUB_RELEASES_URL = "https://github.com/Dawnistrator/Lunaria/releases";
export const GITHUB_ISSUES_URL = "https://github.com/Dawnistrator/Lunaria/issues";
export const GITHUB_LICENSE_URL = "https://github.com/Dawnistrator/Lunaria/blob/main/LICENSE";

const TRUSTED_GITHUB_PREFIX = "https://github.com/Dawnistrator/Lunaria/";

function isTrustedGitHubUrl(url: string | undefined): url is string {
  return typeof url === "string" && url.startsWith(TRUSTED_GITHUB_PREFIX);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FALLBACK_STANDARD_ASSETS: ApkAsset[] = [
  {
    edition: "standard",
    abi: "arm64-v8a",
    label: "arm64-v8a",
    description: {
      en: "Modern 64-bit ARM phones (Android 8.0+, smallest download)",
      id: "Ponsel ARM 64-bit modern (Android 8.0+, ukuran paling ringkas)",
    },
    fileName: "Lunaria-v1.0.0-arm64-v8a.apk",
    sizeBytes: 17965199,
    sizeFormatted: formatBytes(17965199),
    sha256: "ab0702ada14dd594afa9ed6c96f6f43da476b9f53a851be381433bc3ab45368c",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.0.0/Lunaria-v1.0.0-arm64-v8a.apk",
    recommended: true,
  },
  {
    edition: "standard",
    abi: "universal",
    label: "universal",
    description: {
      en: "Works on any Android 8.0+ CPU architecture if you are unsure",
      id: "Kompatibel dengan semua arsitektur CPU Android 8.0+ jika belum yakin",
    },
    fileName: "Lunaria-v1.0.0-universal.apk",
    sizeBytes: 62128702,
    sizeFormatted: formatBytes(62128702),
    sha256: "7cf30300f115ee04868ee3d0cf39d6ed730b6ed53b362653e0885ae29939a207",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.0.0/Lunaria-v1.0.0-universal.apk",
  },
  {
    edition: "standard",
    abi: "armeabi-v7a",
    label: "armeabi-v7a",
    description: {
      en: "Older 32-bit ARM Android phones and dedicated DAPs",
      id: "Perangkat ARM 32-bit lama dan pemutar DAP lawas",
    },
    fileName: "Lunaria-v1.0.0-armeabi-v7a.apk",
    sizeBytes: 16718537,
    sizeFormatted: formatBytes(16718537),
    sha256: "020837d35adf634065dc47bdbeadae1251bfe074d75969bb5d53a2108f7d0d68",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.0.0/Lunaria-v1.0.0-armeabi-v7a.apk",
  },
  {
    edition: "standard",
    abi: "x86_64",
    label: "x86_64",
    description: {
      en: "64-bit x86 Android emulators and ChromeOS devices",
      id: "Emulator Android 64-bit dan perangkat ChromeOS x86_64",
    },
    fileName: "Lunaria-v1.0.0-x86_64.apk",
    sizeBytes: 22116940,
    sizeFormatted: formatBytes(22116940),
    sha256: "0f8fd743d3a8a6f79da7d3006c995617f64aef5de7540dc8348dde5e51da245e",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.0.0/Lunaria-v1.0.0-x86_64.apk",
  },
  {
    edition: "standard",
    abi: "x86",
    label: "x86",
    description: {
      en: "32-bit x86 emulators and legacy Intel Atom tablets",
      id: "Emulator 32-bit dan tablet Intel Atom lawas",
    },
    fileName: "Lunaria-v1.0.0-x86.apk",
    sizeBytes: 19453633,
    sizeFormatted: formatBytes(19453633),
    sha256: "b08ba3a173b611dbc1e1c7fc13eadc3ebc3e45ecaa93bc1832023aec0977c949",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.0.0/Lunaria-v1.0.0-x86.apk",
  },
];

export const FALLBACK_RELEASE: ReleaseInfo = {
  tagName: "v1.0.0",
  name: "Lunaria v1.0.0",
  publishedAt: "2026-11-26T09:35:38Z",
  htmlUrl: "https://github.com/Dawnistrator/Lunaria/releases/tag/v1.0.0",
  assets: FALLBACK_STANDARD_ASSETS,
  editions: {
    standard: FALLBACK_STANDARD_ASSETS,
    eclipse: [],
    classic: [],
  },
};

const EDITION_ABI_ORDER: Record<AndroidEditionId, string[]> = {
  standard: ["arm64-v8a", "universal", "armeabi-v7a", "x86_64", "x86"],
  eclipse: ["arm64-v8a", "universal", "armeabi-v7a", "x86_64", "x86"],
  classic: ["armeabi-v7a", "arm64-v8a", "universal", "x86_64", "x86"],
};

const ABI_MATCH_ORDER = ["arm64-v8a", "universal", "armeabi-v7a", "x86_64", "x86"];

function getAbiDescription(edition: AndroidEditionId, abi: string): { en: string; id: string } {
  if (edition === "eclipse") {
    switch (abi) {
      case "arm64-v8a":
        return {
          en: "Modern 64-bit ARM phones (Android 7.0+, smallest download)",
          id: "Ponsel ARM 64-bit modern (Android 7.0+, ukuran paling ringkas)",
        };
      case "universal":
        return {
          en: "Works on any Android 7.0+ CPU architecture if you are unsure",
          id: "Kompatibel dengan semua arsitektur CPU Android 7.0+ jika belum yakin",
        };
      case "armeabi-v7a":
        return {
          en: "Older 32-bit ARM Android 7.0+ phones and dedicated DAPs",
          id: "Perangkat ARM 32-bit Android 7.0+ dan pemutar DAP lawas",
        };
    }
  }

  if (edition === "classic") {
    switch (abi) {
      case "armeabi-v7a":
        return {
          en: "Legacy 32-bit ARM Android 6.0+ phones and classic DAPs (recommended)",
          id: "Ponsel ARM 32-bit Android 6.0+ lawas dan DAP klasik (disarankan)",
        };
      case "arm64-v8a":
        return {
          en: "64-bit ARM phones wanting minimalist XML Views and minimal RAM footprint",
          id: "Ponsel ARM 64-bit dengan tampilan XML ringan dan pemakaian RAM minimal",
        };
      case "universal":
        return {
          en: "Works on any Android 6.0+ CPU architecture if you are unsure",
          id: "Kompatibel dengan semua arsitektur CPU Android 6.0+ jika belum yakin",
        };
    }
  }

  switch (abi) {
    case "arm64-v8a":
      return {
        en: "Modern 64-bit ARM phones (Android 8.0+, smallest download)",
        id: "Ponsel ARM 64-bit modern (Android 8.0+, ukuran paling ringkas)",
      };
    case "universal":
      return {
        en: "Works on any Android 8.0+ CPU architecture if you are unsure",
        id: "Kompatibel dengan semua arsitektur CPU Android 8.0+ jika belum yakin",
      };
    case "armeabi-v7a":
      return {
        en: "Older 32-bit ARM Android phones and dedicated DAPs",
        id: "Perangkat ARM 32-bit lama dan pemutar DAP lawas",
      };
    case "x86_64":
      return {
        en: "64-bit x86 Android emulators and ChromeOS devices",
        id: "Emulator Android 64-bit dan perangkat ChromeOS x86_64",
      };
    case "x86":
      return {
        en: "32-bit x86 emulators and legacy Intel Atom tablets",
        id: "Emulator 32-bit dan tablet Intel Atom lawas",
      };
    default:
      return {
        en: "Signed Android APK package",
        id: "Paket APK Android bertanda tangan resmi",
      };
  }
}

export function detectEdition(fileName: string): AndroidEditionId {
  const lower = fileName.toLowerCase();
  if (lower.startsWith("lunaria-eclipse-")) return "eclipse";
  if (lower.startsWith("lunaria-classic-")) return "classic";
  return "standard";
}

function extractAbi(fileName: string): string {
  for (const abi of ABI_MATCH_ORDER) {
    if (fileName.includes(abi)) return abi;
  }
  return fileName.replace(/\.apk$/i, "");
}

function sortAssetsForEdition(edition: AndroidEditionId, items: ApkAsset[]): ApkAsset[] {
  const order = EDITION_ABI_ORDER[edition];
  return [...items].sort((a, b) => {
    const ia = order.indexOf(a.abi);
    const ib = order.indexOf(b.abi);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function parseSha256Sums(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match) {
      map[match[2].trim()] = match[1].toLowerCase();
    }
  }
  return map;
}

interface GitHubAssetDto {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubReleaseDto {
  tag_name: string;
  name?: string;
  published_at?: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAssetDto[];
}

async function fetchShaMap(
  rawAssets: GitHubAssetDto[],
  forceFresh: boolean,
): Promise<Record<string, string>> {
  const shaAsset = rawAssets.find((a) => a.name === "SHA256SUMS.txt");
  if (!shaAsset || !isTrustedGitHubUrl(shaAsset.browser_download_url)) {
    return {};
  }
  try {
    const shaRes = await fetch(shaAsset.browser_download_url, {
      ...(forceFresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
      signal: AbortSignal.timeout(3500),
    });
    if (shaRes.ok) {
      return parseSha256Sums(await shaRes.text());
    }
  } catch {
    // Fallback hashes remain empty for unparsed assets
  }
  return {};
}

export async function fetchLatestRelease(forceFresh = false): Promise<ReleaseResult> {
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Lunaria-Website/1.0 (+https://github.com/Dawnistrator/Lunaria)",
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(
      "https://api.github.com/repos/Dawnistrator/Lunaria/releases?per_page=15",
      {
        headers,
        ...(forceFresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
        signal: AbortSignal.timeout(4500),
      },
    );

    if (!response.ok) {
      return { release: FALLBACK_RELEASE, windowsRelease: null, source: "fallback" };
    }

    const releases = (await response.json()) as GitHubReleaseDto[];
    if (!Array.isArray(releases)) {
      return { release: FALLBACK_RELEASE, windowsRelease: null, source: "fallback" };
    }

    const androidDto = releases.find(
      (r) =>
        !r.draft &&
        !r.tag_name.startsWith("win-") &&
        (r.assets ?? []).some((a) => a.name.toLowerCase().endsWith(".apk")),
    );

    const windowsDto = releases.find(
      (r) =>
        !r.draft &&
        r.tag_name.startsWith("win-") &&
        (r.assets ?? []).some((a) => /\.(exe|zip)$/i.test(a.name)),
    );

    const [androidShaMap, windowsShaMap] = await Promise.all([
      androidDto
        ? fetchShaMap(androidDto.assets ?? [], forceFresh)
        : Promise.resolve<Record<string, string>>({}),
      windowsDto
        ? fetchShaMap(windowsDto.assets ?? [], forceFresh)
        : Promise.resolve<Record<string, string>>({}),
    ]);

    const windowsRelease: DesktopReleaseInfo | null = windowsDto
      ? (() => {
          const deskAssets: DesktopAsset[] = (windowsDto.assets ?? [])
            .filter(
              (a) =>
                /\.(exe|zip)$/i.test(a.name) && isTrustedGitHubUrl(a.browser_download_url),
            )
            .map((asset) => {
              const isPortable = asset.name.toLowerCase().endsWith(".zip");
              return {
                kind: (isPortable ? "portable" : "installer") as "installer" | "portable",
                label: isPortable ? "Portable ZIP" : "Windows Installer",
                fileName: asset.name,
                sizeBytes: asset.size,
                sizeFormatted: formatBytes(asset.size),
                sha256: windowsShaMap[asset.name] ?? "",
                downloadUrl: asset.browser_download_url,
              };
            })
            .sort((a, b) => (a.kind === "installer" ? -1 : b.kind === "installer" ? 1 : 0));

          if (deskAssets.length === 0) return null;
          return {
            tagName: windowsDto.tag_name,
            name: windowsDto.name || `Lunaria Desktop ${windowsDto.tag_name}`,
            publishedAt: windowsDto.published_at || "",
            htmlUrl: isTrustedGitHubUrl(windowsDto.html_url)
              ? windowsDto.html_url
              : GITHUB_RELEASES_URL,
            assets: deskAssets,
          };
        })()
      : null;

    if (!androidDto) {
      return { release: FALLBACK_RELEASE, windowsRelease, source: "fallback" };
    }

    const rawApkAssets = (androidDto.assets ?? []).filter(
      (a) => a.name.toLowerCase().endsWith(".apk") && isTrustedGitHubUrl(a.browser_download_url),
    );
    if (rawApkAssets.length === 0) {
      return { release: FALLBACK_RELEASE, windowsRelease, source: "fallback" };
    }

    const fallbackHashes = Object.fromEntries(
      FALLBACK_RELEASE.assets.map((a) => [a.fileName, a.sha256]),
    );

    const parsedAssets: ApkAsset[] = rawApkAssets.map((asset) => {
      const edition = detectEdition(asset.name);
      const abi = extractAbi(asset.name);
      const recommendedAbi = edition === "classic" ? "armeabi-v7a" : "arm64-v8a";
      return {
        edition,
        abi,
        label: abi,
        description: getAbiDescription(edition, abi),
        fileName: asset.name,
        sizeBytes: asset.size,
        sizeFormatted: formatBytes(asset.size),
        sha256: androidShaMap[asset.name] ?? fallbackHashes[asset.name] ?? "",
        downloadUrl: asset.browser_download_url,
        recommended: abi === recommendedAbi,
      };
    });

    const editions: Record<AndroidEditionId, ApkAsset[]> = {
      standard: sortAssetsForEdition(
        "standard",
        parsedAssets.filter((a) => a.edition === "standard"),
      ),
      eclipse: sortAssetsForEdition(
        "eclipse",
        parsedAssets.filter((a) => a.edition === "eclipse"),
      ),
      classic: sortAssetsForEdition(
        "classic",
        parsedAssets.filter((a) => a.edition === "classic"),
      ),
    };

    const assets: ApkAsset[] = [
      ...editions.standard,
      ...editions.eclipse,
      ...editions.classic,
    ];

    return {
      release: {
        tagName: androidDto.tag_name || FALLBACK_RELEASE.tagName,
        name: androidDto.name || `Lunaria ${androidDto.tag_name || FALLBACK_RELEASE.tagName}`,
        publishedAt: androidDto.published_at || FALLBACK_RELEASE.publishedAt,
        htmlUrl: isTrustedGitHubUrl(androidDto.html_url)
          ? androidDto.html_url
          : FALLBACK_RELEASE.htmlUrl,
        assets,
        editions,
      },
      windowsRelease,
      source: "github",
    };
  } catch {
    return { release: FALLBACK_RELEASE, windowsRelease: null, source: "fallback" };
  }
}

export const getLatestRelease = cache(async () => fetchLatestRelease(false));
