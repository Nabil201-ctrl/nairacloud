"use client"

import { useEffect } from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"

import { Page, PageHeader } from "@/components/app-shell/page"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useViewer } from "@/features/auth/session"

const PURPOSES = [
  { value: "website", label: "Website" },
  { value: "api", label: "API / backend" },
  { value: "bot", label: "Bot" },
  { value: "learning", label: "Learning / sandbox" },
  { value: "other", label: "Other" },
] as const

type Step = "purpose" | "keys"

export default function OnboardingPage() {
  const router = useRouter()
  const { data: viewer } = useViewer()
  const [step, setStep] = useState<Step>("purpose")
  const [purpose, setPurpose] = useState<string | null>("")

  useEffect(() => {
    if (viewer && !(viewer as { emailVerifiedAt?: Date | null }).emailVerifiedAt) {
      router.replace("/verify-email")
    }
  }, [viewer, router])

  const addSshKey = () => {
    router.push("/dashboard/ssh-keys")
  }

  const skip = () => {
    router.push("/dashboard")
  }

  return (
    <Page width="narrow">
      <PageHeader
        title="Welcome to NairaCloud"
        description="Set up your account in two quick steps."
      />
      {step === "purpose" && (
        <form onSubmit={(e) => { e.preventDefault(); setStep("keys") }} className="grid gap-4">
          <div className="grid gap-2">
            <label className="text-sm font-medium text-text">What are you building?</label>
            <Select value={purpose} onValueChange={(value: string | null) => setPurpose(value)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose one" />
              </SelectTrigger>
              <SelectContent>
                {PURPOSES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={!purpose} className="w-full">
            Continue
          </Button>
        </form>
      )}
      {step === "keys" && (
        <div className="grid gap-4">
          <div className="grid gap-2">
            <label className="text-sm font-medium text-text">Add your first SSH key</label>
            <p className="text-sm text-text-muted">
              Paste your public key so you can connect to instances over SSH. You can skip and add one later.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={addSshKey} className="flex-1">
              Add SSH key
            </Button>
            <Button variant="outline" onClick={skip} className="flex-1">
              Skip for now
            </Button>
          </div>
        </div>
      )}
    </Page>
  )
}
