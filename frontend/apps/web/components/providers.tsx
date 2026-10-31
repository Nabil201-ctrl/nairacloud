"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@nairacloud/ui";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={200}>
        {children}
        <Toaster
          theme="dark"
          position="top-right"
          closeButton
          toastOptions={{
            classNames: {
              error: "group-[.toaster]:border-danger/40 group-[.toaster]:bg-danger/10 group-[.toaster]:text-text",
              success: "group-[.toaster]:border-accent/35 group-[.toaster]:bg-accent/10 group-[.toaster]:text-text",
            },
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
