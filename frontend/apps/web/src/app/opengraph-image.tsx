import { ImageResponse } from "next/og"

import { OgCard, loadHeadingFont, loadLogoDataUrl } from "@/lib/brand-image"

export const alt = "NairaCloud — cloud instances and clusters for developers and businesses."
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function OpenGraphImage() {
  const logoSrc = await loadLogoDataUrl()
  return new ImageResponse(
    (
      <OgCard
        logoSrc={logoSrc}
        eyebrow="Cloud instances & clusters · priced in Naira"
        title="Instances and clusters for developers and businesses."
      />
    ),
    {
      ...size,
      fonts: [{ name: "Host Grotesk", data: await loadHeadingFont(), style: "normal", weight: 600 }],
    },
  )
}
