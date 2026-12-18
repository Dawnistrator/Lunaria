import assert from "node:assert/strict";
import test from "node:test";
import {
  FALLBACK_WINDOWS_RELEASE,
  buildWindowsReleaseInfo,
  selectAndroidReleaseSource,
  selectWindowsReleaseSources,
} from "./releases.ts";

function asset(tag, name) {
  return {
    name,
    size: 1234,
    browser_download_url: `https://github.com/Dawnistrator/Lunaria/releases/download/${tag}/${name}`,
  };
}

function release(tag_name, assets, flags = {}) {
  return {
    tag_name,
    name: `Lunaria ${tag_name}`,
    published_at: "2026-12-19T00:00:00Z",
    html_url: `https://github.com/Dawnistrator/Lunaria/releases/tag/${tag_name}`,
    assets,
    ...flags,
  };
}

const standardAssets = [
  asset("win-v1.1.0", "Lunaria-v1.1.0-windows-x64-setup.exe"),
  asset("win-v1.1.0", "Lunaria-v1.1.0-windows-x64-portable.zip"),
];
const bundledEclipseAssets = [
  asset("win-v1.1.0", "Lunaria-Eclipse-v1.1.0-windows-x64-setup.exe"),
  asset("win-v1.1.0", "Lunaria-Eclipse-v1.1.0-windows-x64-portable.zip"),
];
const standaloneEclipseAssets = [
  asset("eclipse-win-v1.3.0", "Lunaria-Eclipse-v1.3.0-windows-x64-setup.exe"),
  asset("eclipse-win-v1.3.0", "Lunaria-Eclipse-v1.3.0-windows-x64-portable.zip"),
];

test("selects standalone Eclipse, Standard, and Android releases independently", () => {
  const releases = [
    release("eclipse-win-v1.3.0", standaloneEclipseAssets),
    release("win-v1.1.0", [...standardAssets, ...bundledEclipseAssets]),
    release("v1.1.0", [asset("v1.1.0", "Lunaria-v1.1.0-arm64-v8a.apk")]),
  ];
  const sources = selectWindowsReleaseSources(releases);
  const windows = buildWindowsReleaseInfo(sources, {
    "win-v1.1.0": {
      "Lunaria-v1.1.0-windows-x64-setup.exe": "standard-installer-hash",
      "Lunaria-v1.1.0-windows-x64-portable.zip": "standard-portable-hash",
    },
    "eclipse-win-v1.3.0": {
      "Lunaria-Eclipse-v1.3.0-windows-x64-setup.exe": "eclipse-installer-hash",
      "Lunaria-Eclipse-v1.3.0-windows-x64-portable.zip": "eclipse-portable-hash",
    },
  });

  assert.equal(selectAndroidReleaseSource(releases)?.tag_name, "v1.1.0");
  assert.equal(windows.editionReleases?.standard?.tagName, "win-v1.1.0");
  assert.equal(windows.editionReleases?.eclipse?.tagName, "eclipse-win-v1.3.0");
  assert.equal(windows.editionReleases?.eclipse?.htmlUrl, releases[0].html_url);
  assert.deepEqual(
    windows.editions.standard.map((item) => [item.fileName, item.sha256]),
    standardAssets.map((item) => [item.name, item.name.includes("setup") ? "standard-installer-hash" : "standard-portable-hash"]),
  );
  assert.deepEqual(
    windows.editions.eclipse.map((item) => [item.fileName, item.sha256]),
    standaloneEclipseAssets.map((item) => [item.name, item.name.includes("setup") ? "eclipse-installer-hash" : "eclipse-portable-hash"]),
  );
  assert.equal(windows.tagName, "win-v1.1.0");
});

test("ignores ineligible and unusable standalone releases, then uses bundled Eclipse assets", () => {
  const releases = [
    release("eclipse-win-v1.4.0", standaloneEclipseAssets, { prerelease: true }),
    release("eclipse-win-v1.3.0", [asset("eclipse-win-v1.3.0", "SHA256SUMS.txt")]),
    release("win-v1.2.0", [asset("win-v1.2.0", "Lunaria-v1.2.0-windows-x64-debug.exe")]),
    release("win-v1.1.0", [...standardAssets, ...bundledEclipseAssets]),
  ];
  const sources = selectWindowsReleaseSources(releases);
  const windows = buildWindowsReleaseInfo(sources, {
    "win-v1.1.0": {
      "Lunaria-Eclipse-v1.1.0-windows-x64-setup.exe": "bundled-eclipse-installer-hash",
      "Lunaria-Eclipse-v1.1.0-windows-x64-portable.zip": "bundled-eclipse-portable-hash",
    },
  });

  assert.equal(sources.standard?.tag_name, "win-v1.1.0");
  assert.equal(sources.eclipse?.tag_name, "win-v1.1.0");
  assert.equal(windows.editionReleases?.eclipse?.htmlUrl, releases[3].html_url);
  assert.equal(windows.editions.eclipse[0]?.sha256, "bundled-eclipse-installer-hash");
});

test("keeps the established Windows fallback when GitHub has no usable desktop release", () => {
  const windows = buildWindowsReleaseInfo({ standard: null, eclipse: null });

  assert.equal(windows.tagName, FALLBACK_WINDOWS_RELEASE.tagName);
  assert.equal(windows.htmlUrl, FALLBACK_WINDOWS_RELEASE.htmlUrl);
  assert.deepEqual(windows.editions.standard, FALLBACK_WINDOWS_RELEASE.editions.standard);
  assert.deepEqual(windows.editions.eclipse, FALLBACK_WINDOWS_RELEASE.editions.eclipse);
  assert.equal(windows.editionReleases?.eclipse, null);
});
