import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-semibold tracking-[-0.01em] transition-all duration-150 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 outline-none focus-visible:border-blue-400 focus-visible:ring-[3px] focus-visible:ring-blue-400/20 active:scale-[0.98] aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: 'border border-[#3b82f6] bg-[#2563eb] text-white shadow-[0_6px_16px_rgba(29,78,216,0.24)] hover:border-[#60a5fa] hover:bg-[#1d4ed8] hover:shadow-[0_8px_20px_rgba(29,78,216,0.30)]',
        destructive:
          'border border-[#9a554b] bg-[#9a554b] text-white shadow-[0_5px_14px_rgba(122,58,50,0.14)] hover:bg-[#88483f] focus-visible:ring-[#9a554b]/20',
        outline:
          'border border-[#2a3a50] bg-[#0c1420] text-[#c7d0dc] shadow-sm hover:border-[#466284] hover:bg-[#131e2d] hover:text-[#f4f7fb]',
        secondary:
          'border border-[#2a3a50] bg-[#162131] text-[#c7d0dc] shadow-sm hover:bg-[#1b2a3d]',
        ghost:
          'text-[#8b99ab] hover:bg-[#162131] hover:text-[#f4f7fb]',
        link: 'text-[#60a5fa] underline-offset-4 hover:text-[#93c5fd] hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2 has-[>svg]:px-3.5',
        sm: 'h-8.5 gap-1.5 rounded-lg px-3 has-[>svg]:px-2.5',
        lg: 'h-11 rounded-xl px-6 has-[>svg]:px-4',
        icon: 'size-9',
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
