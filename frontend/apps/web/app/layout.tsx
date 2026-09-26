import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { GeistSans } from "geist/font/sans";
import { Providers } from "@/components/providers";
import "./globals.css";

const geist = GeistSans({ preload: false });

const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "NairaCloud — Your cloud. Built for Nigeria.", template: "%s · NairaCloud" },
  description: "Naira-priced cloud instances with Paystack payments. Deploy and SSH in minutes. No dollar card required.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_WEB_URL ?? "https://www.nairacloud.xyz"),
  icons: { icon: "/icon.svg" },
  openGraph: {
    type: "website",
    siteName: "NairaCloud",
    title: "NairaCloud — Your cloud. Built for Nigeria.",
    description: "Naira pricing, Paystack checkout, servers online in minutes.",
    images: [{ url: "/og-image", width: 1200, height: 630, alt: "NairaCloud — Your cloud. Built for Nigeria." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "NairaCloud",
    description: "Your cloud. Built for Nigeria.",
    images: ["/twitter-image"],
  },
};

export const viewport: Viewport = { themeColor: "#0A0A0B" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable}`}>
      <body className="antialiased selection:bg-accent selection:text-accent-fg">
        <a href="#main" className="sr-only">Skip to content</a>
        <Providers>
          <main id="main">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
