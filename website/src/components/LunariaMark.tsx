import React from "react";

export type LunariaMarkVariant = "standard" | "eclipse" | "classic";

interface LunariaMarkProps {
  className?: string;
  variant?: LunariaMarkVariant;
}

const LUNARIA_MONOGRAM_PATH =
  "M 27.43 23 H 33.33 A 4.43 4.43 0 0 1 37.76 27.43 V 64.33 A 5.9 5.9 0 0 0 43.67 70.24 H 80.57 A 4.43 4.43 0 0 1 85 74.67 V 80.57 A 4.43 4.43 0 0 1 80.57 85 H 27.43 A 4.43 4.43 0 0 1 23 80.57 V 27.43 A 4.43 4.43 0 0 1 27.43 23 Z M 82.27 46.44 A 17.71 17.71 0 1 1 67.14 24.6 A 13.29 13.29 0 1 0 82.27 46.44 Z M 70.24 39.98 A 4.06 4.06 0 1 1 78.36 39.98 A 4.06 4.06 0 1 1 70.24 39.98 Z";

/** Lunaria monogram mark across Standard (Lunar Indigo), Eclipse (Pure Black), and Classic (Moonlight Silver). */
export function LunariaMark({
  className = "h-7 w-7",
  variant = "standard",
}: LunariaMarkProps) {
  const foregroundFill = variant === "classic" ? "#161E42" : "#F4F6FC";

  return (
    <svg
      viewBox="0 0 108 108"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {variant === "standard" && (
        <rect width="108" height="108" rx="24" fill="#32428A" />
      )}
      {variant === "eclipse" && (
        <rect
          x="1.5"
          y="1.5"
          width="105"
          height="105"
          rx="22.5"
          fill="#000000"
          stroke="rgba(244, 246, 252, 0.24)"
          strokeWidth="3"
        />
      )}
      {variant === "classic" && (
        <rect
          x="1.5"
          y="1.5"
          width="105"
          height="105"
          rx="22.5"
          fill="#F2F5FC"
          stroke="rgba(22, 30, 66, 0.18)"
          strokeWidth="3"
        />
      )}
      <path fill={foregroundFill} d={LUNARIA_MONOGRAM_PATH} />
    </svg>
  );
}
