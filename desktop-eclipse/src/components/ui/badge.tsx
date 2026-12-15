import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium mono-tabular",
  {
    variants: {
      variant: {
        default: "border-[var(--line)] bg-white/[0.05] text-[var(--text-muted)]",
        accent:
          "border-[var(--accent)]/40 bg-[var(--accent-fill)]/35 text-[var(--accent)]",
        hires:
          "border-amber-300/35 bg-amber-400/10 text-amber-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
