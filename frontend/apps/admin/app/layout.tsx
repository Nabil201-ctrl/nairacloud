import type { Metadata } from "next";
import { Toaster } from "sonner";
import { AdminShell } from "@/components/admin-shell";
import { Providers } from "@/components/providers";
import { SentryNextJsErrorBoundary, SentryClientComponentBoundary } from "./components/sentry-boundary";
import "./globals.css";

export const metadata: Metadata = { title: "Admin · NairaCloud", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">
        <a href="#main" className="sr-only">Skip to content</a>
        <SentryNextJsErrorBoundary>
          <SentryClientComponentBoundary>
            <Providers>
              <AdminShell>
                {children}
              </AdminShell>
              <Toaster position="bottom-right" theme="dark" toastOptions={{ style: { background: "var(--surface-hover)", border: "1px solid var(--border-hover)", color: "var(--text)" } }} />
            </Providers>
          </SentryClientComponentBoundary>
        </SentryNextJsErrorBoundary>
      </body>
    </html>
  );
}