import { createMetadata } from "@/lib/metadata"

export const metadata = createMetadata({
  title: "Sign out",
  description: "Sign out of your NairaCloud account.",
  path: "/signout",
  noIndex: true,
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
