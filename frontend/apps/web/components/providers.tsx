"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
// Initialize PostHog (analytics + exception autocapture) on the client.
import { posthog } from "@nairacloud/ui";

void posthog;

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster theme="dark" position="top-right" />
    </QueryClientProvider>
  );
}
