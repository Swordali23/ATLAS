import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

const styles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        secondary: "border border-line bg-surface text-ink hover:bg-sunken",
        ghost: "text-muted hover:bg-sunken hover:text-ink",
        soft: "bg-primary-soft text-primary hover:brightness-95 dark:hover:brightness-125",
        danger: "bg-bad-fill text-white hover:brightness-95",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: { md: "h-10 px-4", sm: "h-8 px-3 text-sm", lg: "h-12 px-6 text-base", icon: "size-10", "icon-sm": "size-8", inline: "relative h-auto p-0 after:absolute after:-inset-y-2.5 after:inset-x-0" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof styles> { asChild?: boolean; pending?: boolean }

export function Button({ className, variant, size, asChild, pending, children, disabled, type = "button", ...props }: ButtonProps) {
  const cls = cn(styles({ variant, size }), className);
  if (asChild) return <Slot className={cls} {...props}>{children}</Slot>;
  return <button type={type} className={cls} disabled={disabled || pending} aria-busy={pending || undefined} {...props}>{pending && <LoaderCircle className="animate-spin" />}{children}</button>;
}
