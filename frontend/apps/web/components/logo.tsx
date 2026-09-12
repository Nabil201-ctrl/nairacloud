import { cn } from "@nairacloud/ui";

export function Logo({ className }: { className?: string }) {
  return (
    <a href="/" className={cn("flex items-center gap-2.5", className)} aria-label="NairaCloud home">
      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-lg font-black text-accent-fg">N</span>
      <span className="text-[17px] font-bold tracking-tight">NairaCloud</span>
    </a>
  );
}
