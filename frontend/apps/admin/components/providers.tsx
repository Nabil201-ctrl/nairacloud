"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { TooltipProvider } from "@nairacloud/ui";
import { ThemeProvider } from "next-themes";
import { RealtimeProvider } from "./realtime-provider";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
        <TooltipProvider delayDuration={200}>
          <RealtimeProvider>{children}</RealtimeProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}