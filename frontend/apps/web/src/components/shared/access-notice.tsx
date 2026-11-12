import { Icon } from "@/components/shared/icon"

export function AccessNotice({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="mb-5 flex items-start gap-3 rounded-xl border border-warning/35 bg-warning/[0.07] px-4 py-3 text-sm text-foreground">
      <span className="mt-0.5 text-warning"><Icon name="clock" size="sm" /></span>
      <p>{children}</p>
    </div>
  )
}
