import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, orientation = "horizontal", "aria-label": ariaLabel, ...props }, ref) => {
  const isVertical = orientation === "vertical";
  return (
    <SliderPrimitive.Root
      ref={ref}
      orientation={orientation}
      className={cn(
        "relative flex touch-none select-none items-center cursor-pointer",
        isVertical ? "flex-col h-full w-5 justify-center" : "w-full h-4",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        className={cn(
          "relative grow overflow-hidden rounded-full bg-white/12",
          isVertical ? "w-1.5 h-full" : "h-1.5 w-full",
        )}
      >
        <SliderPrimitive.Range
          className={cn(
            "absolute bg-[var(--accent)]",
            isVertical ? "w-full bottom-0" : "h-full",
          )}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb aria-label={ariaLabel} className="block h-3.5 w-3.5 rounded-full border-2 border-[var(--accent)] bg-[#F5F7FC] shadow-md transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]" />
    </SliderPrimitive.Root>
  );
});
Slider.displayName = SliderPrimitive.Root.displayName;
