import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-[10px] border border-[#2a3a50] bg-[#0c1420] px-3 text-base text-[#f4f7fb] shadow-[inset_0_1px_0_rgba(255,255,255,0.02),0_4px_12px_rgba(0,0,0,0.12)] outline-none transition-[color,box-shadow,border-color,background-color] placeholder:text-[#657287] selection:bg-[#2563eb] selection:text-white file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-[#c7d0dc] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 md:text-sm",
        "hover:border-[#466284] focus-visible:border-[#3b82f6] focus-visible:bg-[#0f1a2a] focus-visible:ring-[3px] focus-visible:ring-[#3b82f6]/14",
        "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
