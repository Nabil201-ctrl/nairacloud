import type { ReactNode } from "react";
import { cn } from "@nairacloud/ui";

/** A quiet label above a heading. Sentence case, no tracking. */
export function Eyebrow({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={cn("inline-flex items-center gap-2 text-[13px] text-text-muted", className)}
    >
      {children}
    </p>
  );
}
