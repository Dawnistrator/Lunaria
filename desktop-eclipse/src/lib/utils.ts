import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AudioSpec } from "@/types/eclipse";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function formatSpecShort(spec: AudioSpec): string {
  const srKhz =
    spec.sample_rate_hz > 0
      ? spec.sample_rate_hz % 1000 === 0
        ? `${spec.sample_rate_hz / 1000}k`
        : `${(spec.sample_rate_hz / 1000).toFixed(1)}k`
      : "";
  if (spec.is_lossless && spec.bit_depth > 0 && srKhz) {
    return `${spec.codec} · ${spec.bit_depth}/${srKhz}`;
  }
  if (spec.bitrate_kbps > 0 && srKhz) {
    return `${spec.codec} · ${spec.bitrate_kbps}k`;
  }
  return srKhz ? `${spec.codec} · ${srKhz}` : spec.codec;
}

export function isHiResSpec(spec: AudioSpec): boolean {
  return spec.is_lossless && (spec.bit_depth >= 24 || spec.sample_rate_hz > 48_000);
}

export function artworkSrc(artworkHash?: string | null, artworkUri?: string | null): string | null {
  if (artworkHash && /^[a-fA-F0-9]{16,128}$/.test(artworkHash)) {
    return `http://lunaria-art.localhost/${artworkHash}.jpg`;
  }
  if (artworkUri) {
    const file = artworkUri.replace(/\\/g, "/").split("/").pop();
    if (file) {
      return `http://lunaria-art.localhost/${encodeURIComponent(file)}`;
    }
  }
  return null;
}

export function normalizeDeviceKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
