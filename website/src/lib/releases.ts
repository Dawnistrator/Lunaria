import { cache } from "react";

export type AndroidEditionId = "standard" | "eclipse" | "classic";
export type WindowsEditionId = "standard" | "eclipse";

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
  edition: WindowsEditionId;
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
  editions: Record<WindowsEditionId, DesktopAsset[]>;
  editionReleases?: Record<WindowsEditionId, DesktopEditionReleaseInfo | null>;
}

export interface DesktopEditionReleaseInfo {
  tagName: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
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
    description: getAbiDescription("standard", "arm64-v8a"),
    fileName: "Lunaria-v1.1.0-arm64-v8a.apk",
    sizeBytes: 17916519,
    sizeFormatted: formatBytes(17916519),
    sha256: "20f3248a12231cc7c812c362742e246e2542d5e8d72dbd3ad079e34e156d361d",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-v1.1.0-arm64-v8a.apk",
    recommended: true,
  },
  {
    edition: "standard",
    abi: "universal",
    label: "universal",
    description: getAbiDescription("standard", "universal"),
    fileName: "Lunaria-v1.1.0-universal.apk",
    sizeBytes: 62080022,
    sizeFormatted: formatBytes(62080022),
    sha256: "ecc25003664c5964bb1f055d5948c4615b22d60fcb70bd3c842b226b86b4d95c",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-v1.1.0-universal.apk",
  },
];

const FALLBACK_ECLIPSE_ASSETS: ApkAsset[] = [
  {
    edition: "eclipse",
    abi: "arm64-v8a",
    label: "arm64-v8a",
    description: getAbiDescription("eclipse", "arm64-v8a"),
    fileName: "Lunaria-Eclipse-v1.1.0-arm64-v8a.apk",
    sizeBytes: 16183991,
    sizeFormatted: formatBytes(16183991),
    sha256: "54d2ca82a228d7dbc311397b80e0bf468f1ecddbe2b61ef5cb8166399faff752",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-Eclipse-v1.1.0-arm64-v8a.apk",
    recommended: true,
  },
  {
    edition: "eclipse",
    abi: "universal",
    label: "universal",
    description: getAbiDescription("eclipse", "universal"),
    fileName: "Lunaria-Eclipse-v1.1.0-universal.apk",
    sizeBytes: 60347494,
    sizeFormatted: formatBytes(60347494),
    sha256: "84c572b69122af5dfe7c4fd7ff14da089e6d2fb020f35403406b8ffc3960c840",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-Eclipse-v1.1.0-universal.apk",
  },
];

const FALLBACK_CLASSIC_ASSETS: ApkAsset[] = [
  {
    edition: "classic",
    abi: "armeabi-v7a",
    label: "armeabi-v7a",
    description: getAbiDescription("classic", "armeabi-v7a"),
    fileName: "Lunaria-Classic-v1.1.0-armeabi-v7a.apk",
    sizeBytes: 13586284,
    sizeFormatted: formatBytes(13586284),
    sha256: "438a4f5e01946cdf130265a8bb4c3e140c93719616b24a681fbd53b1deda2d15",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-Classic-v1.1.0-armeabi-v7a.apk",
    recommended: true,
  },
  {
    edition: "classic",
    abi: "arm64-v8a",
    label: "arm64-v8a",
    description: getAbiDescription("classic", "arm64-v8a"),
    fileName: "Lunaria-Classic-v1.1.0-arm64-v8a.apk",
    sizeBytes: 14832936,
    sizeFormatted: formatBytes(14832936),
    sha256: "2fbfcaf4a0853f9799db38bbc51e6c791af02e248ab429385d47b524b95658b1",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-Classic-v1.1.0-arm64-v8a.apk",
  },
  {
    edition: "classic",
    abi: "universal",
    label: "universal",
    description: getAbiDescription("classic", "universal"),
    fileName: "Lunaria-Classic-v1.1.0-universal.apk",
    sizeBytes: 58948996,
    sizeFormatted: formatBytes(58948996),
    sha256: "5cf8b90952eb4cbe3b70e8cd20d51fd23087e5b113443e0574d5993bb20af460",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/v1.1.0/Lunaria-Classic-v1.1.0-universal.apk",
  },
];

export const FALLBACK_RELEASE: ReleaseInfo = {
  tagName: "v1.1.0",
  name: "Lunaria v1.1.0",
  publishedAt: "2026-12-14T18:52:22Z",
  htmlUrl: "https://github.com/Dawnistrator/Lunaria/releases/tag/v1.1.0",
  assets: [
    ...FALLBACK_STANDARD_ASSETS,
    ...FALLBACK_ECLIPSE_ASSETS,
    ...FALLBACK_CLASSIC_ASSETS,
  ],
  editions: {
    standard: FALLBACK_STANDARD_ASSETS,
    eclipse: FALLBACK_ECLIPSE_ASSETS,
    classic: FALLBACK_CLASSIC_ASSETS,
  },
};

const FALLBACK_WINDOWS_STANDARD_ASSETS: DesktopAsset[] = [
  {
    edition: "standard",
    kind: "installer",
    label: "Windows Installer",
    fileName: "Lunaria-v1.0.0-windows-x64-setup.exe",
    sizeBytes: 8020296,
    sizeFormatted: formatBytes(8020296),
    sha256: "35ed0d02e773e1d720bdfadf6bf99c0073f193c64ed7342cc4bad7e9e9bb4056",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/win-v1.0.0/Lunaria-v1.0.0-windows-x64-setup.exe",
  },
  {
    edition: "standard",
    kind: "portable",
    label: "Portable ZIP",
    fileName: "Lunaria-v1.0.0-windows-x64-portable.zip",
    sizeBytes: 11186476,
    sizeFormatted: formatBytes(11186476),
    sha256: "61d282dee9575e349932b23fa2b93924d37ea3d847ab6d2647b3ad1fc7840a7b",
    downloadUrl: "https://github.com/Dawnistrator/Lunaria/releases/download/win-v1.0.0/Lunaria-v1.0.0-windows-x64-portable.zip",
  },
];

export const FALLBACK_WINDOWS_RELEASE: DesktopReleaseInfo = {
  tagName: "win-v1.0.0",
  name: "Lunaria Windows win-v1.0.0",
  publishedAt: "2026-11-28T00:36:50Z",
  htmlUrl: "https://github.com/Dawnistrator/Lunaria/releases/tag/win-v1.0.0",
  assets: FALLBACK_WINDOWS_STANDARD_ASSETS,
  editions: {
    standard: FALLBACK_WINDOWS_STANDARD_ASSETS,
    eclipse: [],
  },
  editionReleases: {
    standard: {
      tagName: "win-v1.0.0",
      name: "Lunaria Windows win-v1.0.0",
      publishedAt: "2026-11-28T00:36:50Z",
      htmlUrl: "https://github.com/Dawnistrator/Lunaria/releases/tag/win-v1.0.0",
    },
    eclipse: null,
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

export function detectWindowsEdition(fileName: string): WindowsEditionId {
  return fileName.toLowerCase().startsWith("lunaria-eclipse-") ? "eclipse" : "standard";
}

function sortDesktopAssets(items: DesktopAsset[]): DesktopAsset[] {
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "installer" ? -1 : 1;
    }
    return a.fileName.localeCompare(b.fileName);
  });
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

export interface GitHubReleaseDto {
  tag_name: string;
  name?: string;
  published_at?: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAssetDto[];
}

const WINDOWS_TAG_PATTERNS: Record<WindowsEditionId, RegExp> = {
  standard: /^win-v\d+\.\d+\.\d+$/i,
  eclipse: /^eclipse-win-v\d+\.\d+\.\d+$/i,
};

function isUsableWindowsAsset(asset: GitHubAssetDto, edition: WindowsEditionId): boolean {
  const namePattern =
    edition === "eclipse"
      ? /^Lunaria-Eclipse-v\d+\.\d+\.\d+-windows-x64-(?:setup\.exe|portable\.zip)$/i
      : /^Lunaria-v\d+\.\d+\.\d+-windows-x64-(?:setup\.exe|portable\.zip)$/i;
  return namePattern.test(asset.name) && isTrustedGitHubUrl(asset.browser_download_url);
}

function isEligibleWindowsRelease(release: GitHubReleaseDto, edition: WindowsEditionId): boolean {
  return (
    !release.draft &&
    !release.prerelease &&
    WINDOWS_TAG_PATTERNS[edition].test(release.tag_name)
  );
}

export interface WindowsReleaseSources {
  standard: GitHubReleaseDto | null;
  eclipse: GitHubReleaseDto | null;
}

export function selectWindowsReleaseSources(releases: GitHubReleaseDto[]): WindowsReleaseSources {
  const standard = releases.find(
    (release) =>
      isEligibleWindowsRelease(release, "standard") &&
      (release.assets ?? []).some((asset) => isUsableWindowsAsset(asset, "standard")),
  ) ?? null;

  const standaloneEclipse = releases.find(
    (release) =>
      isEligibleWindowsRelease(release, "eclipse") &&
      (release.assets ?? []).some((asset) => isUsableWindowsAsset(asset, "eclipse")),
  );

  const bundledEclipse = releases.find(
    (release) =>
      isEligibleWindowsRelease(release, "standard") &&
      (release.assets ?? []).some((asset) => isUsableWindowsAsset(asset, "eclipse")),
  );

  return { standard, eclipse: standaloneEclipse ?? bundledEclipse ?? null };
}

export function selectAndroidReleaseSource(releases: GitHubReleaseDto[]): GitHubReleaseDto | null {
  return (
    releases.find(
      (release) =>
        !release.draft &&
        !/^(?:win-|eclipse-win-)/i.test(release.tag_name) &&
        (release.assets ?? []).some((asset) => asset.name.toLowerCase().endsWith(".apk")),
    ) ?? null
  );
}

function desktopEditionReleaseInfo(release: GitHubReleaseDto): DesktopEditionReleaseInfo {
  const tagName = release.tag_name || FALLBACK_WINDOWS_RELEASE.tagName;
  return {
    tagName,
    name: release.name || `Lunaria Windows ${tagName}`,
    publishedAt: release.published_at || "",
    htmlUrl: isTrustedGitHubUrl(release.html_url) ? release.html_url : GITHUB_RELEASES_URL,
  };
}

function parseDesktopAssets(
  release: GitHubReleaseDto,
  edition: WindowsEditionId,
  shaMap: Record<string, string>,
): DesktopAsset[] {
  return sortDesktopAssets(
    (release.assets ?? [])
      .filter((asset) => isUsableWindowsAsset(asset, edition))
      .map((asset) => {
        const isPortable = asset.name.toLowerCase().endsWith(".zip");
        return {
          edition,
          kind: (isPortable ? "portable" : "installer") as "installer" | "portable",
          label: isPortable ? "Portable ZIP" : "Windows Installer",
          fileName: asset.name,
          sizeBytes: asset.size,
          sizeFormatted: formatBytes(asset.size),
          sha256: shaMap[asset.name] ?? "",
          downloadUrl: asset.browser_download_url,
        };
      }),
  );
}

export function buildWindowsReleaseInfo(
  sources: WindowsReleaseSources,
  shaMaps: Record<string, Record<string, string>> = {},
): DesktopReleaseInfo {
  const standardAssets = sources.standard
    ? parseDesktopAssets(sources.standard, "standard", shaMaps[sources.standard.tag_name] ?? {})
    : FALLBACK_WINDOWS_RELEASE.editions.standard;
  const eclipseAssets = sources.eclipse
    ? parseDesktopAssets(sources.eclipse, "eclipse", shaMaps[sources.eclipse.tag_name] ?? {})
    : FALLBACK_WINDOWS_RELEASE.editions.eclipse;
  const standardInfo = sources.standard
    ? desktopEditionReleaseInfo(sources.standard)
    : FALLBACK_WINDOWS_RELEASE.editionReleases?.standard ?? null;
  const eclipseInfo = sources.eclipse ? desktopEditionReleaseInfo(sources.eclipse) : null;
  const primaryInfo = standardInfo ?? FALLBACK_WINDOWS_RELEASE.editionReleases?.standard;

  return {
    tagName: primaryInfo?.tagName ?? FALLBACK_WINDOWS_RELEASE.tagName,
    name: primaryInfo?.name ?? FALLBACK_WINDOWS_RELEASE.name,
    publishedAt: primaryInfo?.publishedAt ?? FALLBACK_WINDOWS_RELEASE.publishedAt,
    htmlUrl: primaryInfo?.htmlUrl ?? FALLBACK_WINDOWS_RELEASE.htmlUrl,
    assets: [...standardAssets, ...eclipseAssets],
    editions: { standard: standardAssets, eclipse: eclipseAssets },
    editionReleases: { standard: standardInfo, eclipse: eclipseInfo },
  };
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
      "https://api.github.com/repos/Dawnistrator/Lunaria/releases?per_page=100",
      {
        headers,
        ...(forceFresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
        signal: AbortSignal.timeout(4500),
      },
    );

    if (!response.ok) {
      return { release: FALLBACK_RELEASE, windowsRelease: FALLBACK_WINDOWS_RELEASE, source: "fallback" };
    }

    const releases = (await response.json()) as GitHubReleaseDto[];
    if (!Array.isArray(releases)) {
      return { release: FALLBACK_RELEASE, windowsRelease: FALLBACK_WINDOWS_RELEASE, source: "fallback" };
    }

    const androidDto = selectAndroidReleaseSource(releases);

    const windowsSources = selectWindowsReleaseSources(releases);
    const windowsSourceReleases = Array.from(
      new Map(
        [windowsSources.standard, windowsSources.eclipse]
          .filter((release): release is GitHubReleaseDto => Boolean(release))
          .map((release) => [release.tag_name, release]),
      ).values(),
    );
    const [androidShaMap, ...windowsShaMapsByRelease] = await Promise.all([
      androidDto
        ? fetchShaMap(androidDto.assets ?? [], forceFresh)
        : Promise.resolve<Record<string, string>>({}),
      ...windowsSourceReleases.map((release) =>
        fetchShaMap(release.assets ?? [], forceFresh),
      ),
    ]);
    const windowsShaMaps = Object.fromEntries(
      windowsSourceReleases.map((release, index) => [
        release.tag_name,
        windowsShaMapsByRelease[index],
      ]),
    );
    const windowsRelease = buildWindowsReleaseInfo(windowsSources, windowsShaMaps);

    if (!androidDto) {
      return {
        release: FALLBACK_RELEASE,
        windowsRelease,
        source: "fallback",
      };
    }

    const rawApkAssets = (androidDto.assets ?? []).filter(
      (a) => a.name.toLowerCase().endsWith(".apk") && isTrustedGitHubUrl(a.browser_download_url),
    );
    if (rawApkAssets.length === 0) {
      return {
        release: FALLBACK_RELEASE,
        windowsRelease,
        source: "fallback",
      };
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
    return {
      release: FALLBACK_RELEASE,
      windowsRelease: FALLBACK_WINDOWS_RELEASE,
      source: "fallback",
    };
  }
}

export const getLatestRelease = cache(async () => fetchLatestRelease(false));
