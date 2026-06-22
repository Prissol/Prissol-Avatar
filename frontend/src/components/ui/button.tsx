import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-[#f52542] to-[#c41230] text-white shadow-[0_4px_14px_rgba(227,24,55,0.35)] hover:shadow-[0_6px_20px_rgba(227,24,55,0.45)] hover:brightness-110 focus-visible:ring-domino-red",
        secondary:
          "bg-gradient-to-b from-[#0a7cb0] to-[#0d4369] text-white shadow-[0_4px_14px_rgba(0,100,145,0.35)] hover:brightness-110 focus-visible:ring-domino-blue",
        outline:
          "border-2 border-domino-red bg-white text-domino-red hover:bg-red-50 focus-visible:ring-domino-red",
        ghost: "text-domino-blue hover:bg-blue-50 focus-visible:ring-domino-blue",
        destructive: "bg-red-600 text-white hover:bg-red-700",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-14 rounded-2xl px-8 text-base",
        xl: "h-16 rounded-2xl px-10 text-lg",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
