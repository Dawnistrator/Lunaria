import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-xs font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--text-primary)] text-[var(--theme-base)] hover:bg-white active:scale-[0.98]",
        glass:
          "bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--line)] hover:bg-[var(--active-surface)] active:scale-[0.98]",
        ghost:
          "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-white active:scale-[0.98]",
        destructive:
          "bg-rose-950/60 text-rose-200 border border-rose-500/30 hover:bg-rose-900/70",
      },
      size: {
        default: "h-8 px-3.5",
        sm: "h-7 px-2.5 text-[11px] rounded-lg",
        lg: "h-9 px-4 text-sm",
        icon: "h-8 w-8 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "glass",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
Button.displayName = "Button";
