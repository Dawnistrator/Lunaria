import React from "react";

export type LunariaMarkVariant = "standard" | "eclipse" | "classic";

interface LunariaMarkProps {
  className?: string;
  variant?: LunariaMarkVariant;
}

const MARK_SRC: Record<LunariaMarkVariant, string> = {
  standard: "/mark.svg",
  eclipse: "/mark-eclipse.svg",
  classic: "/mark-classic.svg",
};

/**
 * The Lunaria mascot mark at small sizes: her simplified silhouette on the edition tile,
 * Lunar Indigo for Lunaria, Pure Black for Eclipse, and Moonlight Silver for Classic.
 */
export function LunariaMark({
  className = "h-7 w-7",
  variant = "standard",
}: LunariaMarkProps) {
  return (
    <img
      src={MARK_SRC[variant]}
      alt=""
      aria-hidden="true"
      width={108}
      height={108}
      decoding="async"
      className={className}
    />
  );
}
