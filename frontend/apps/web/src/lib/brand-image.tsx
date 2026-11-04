import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { themeColors } from "@/lib/theme"

/**
 * Renderers for next/og ImageResponse (OG/Twitter images, app icons).
 * ImageResponse can't read CSS variables, so colours come from src/lib/theme.ts.
 */

export function loadHeadingFont() {
  // Host Grotesk SemiBold (OFL) — static TTF, since Satori can't use woff2/variable fonts.
  return readFile(join(process.cwd(), "src/assets/fonts/HostGrotesk-SemiBold.ttf"))
}

export async function loadLogoDataUrl(): Promise<string> {
  const logo = await readFile(join(process.cwd(), "public/logo.png"))
  return `data:image/png;base64,${logo.toString("base64")}`
}

/** NairaCloud mark for OG cards (pass data URL from loadLogoDataUrl). */
export function BrandMark({ size, src }: { size: number; src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} width={size} height={size} alt="" />
  )
}

/** 1200×630 social card: mark + wordmark, title, domain. */
export function OgCard({
  title,
  eyebrow,
  logoSrc,
}: {
  title: string
  eyebrow: string
  logoSrc: string
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: `radial-gradient(60% 70% at 85% 0%, ${themeColors.brandWash}, transparent 70%), ${themeColors.background}`,
        color: themeColors.foreground,
        fontFamily: "Host Grotesk",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <BrandMark size={64} src={logoSrc} />
        <span style={{ fontSize: 44, letterSpacing: -1 }}>NairaCloud</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <span style={{ fontSize: 26, color: themeColors.brand, letterSpacing: 4, textTransform: "uppercase" }}>{eyebrow}</span>
        <span style={{ fontSize: 76, lineHeight: 1.02, letterSpacing: -2.5, maxWidth: 980 }}>{title}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: themeColors.mutedForeground }}>
        <span>www.nairacloud.xyz</span>
        <span>Instances · Plans · Billing · SSH Keys · Support</span>
      </div>
    </div>
  )
}
