"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useCreateInstance } from "@/features/instances/instances"

const createInstanceSchema = z.object({
  planId: z.string().min(1, "Select a plan"),
  hostname: z.string().min(1, "Enter a hostname"),
  image: z.enum(["ubuntu-22.04", "ubuntu-24.04", "debian-12", "almalinux-9", "wordpress"]),
  imageType: z.enum(["os", "app"]).default("os"),
  region: z.string().min(1, "Select a region"),
  payWith: z.enum(["wallet", "checkout"]),
})

export default function NewInstancePage() {
  const router = useRouter()
  const createInstance = useCreateInstance()
  const [plans, setPlans] = useState<Array<{ id: string; name: string; priceNgn: number }>>([])

  const form = useForm<z.infer<typeof createInstanceSchema>>({
    resolver: zodResolver(createInstanceSchema),
    defaultValues: {
      planId: "",
      hostname: "",
      image: "ubuntu-24.04",
      imageType: "os",
      region: "Nigeria",
      payWith: "wallet",
    },
  })

  const onSubmit = async (values: z.infer<typeof createInstanceSchema>) => {
    try {
      await createInstance.mutateAsync(values)
      toast.success("Instance creation started")
      router.push("/dashboard/instances")
    } catch {
      // error toast handled by mutation or sonner
    }
  }

  return (
    <Page width="narrow">
      <PageHeader title="Create instance" description="Launch a new virtual private server." />
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 max-w-2xl">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Hostname</label>
            <Input {...form.register("hostname")} placeholder="web-01" />
            {form.formState.errors.hostname && (
              <span className="text-xs text-destructive">{form.formState.errors.hostname.message}</span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Plan</label>
            <Select {...form.register("planId")}>
              {plans.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} — ₦{p.priceNgn}
                </SelectItem>
              ))}
            </Select>
            {form.formState.errors.planId && (
              <span className="text-xs text-destructive">{form.formState.errors.planId.message}</span>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Image</label>
            <Select {...form.register("image")}>
              <SelectItem value="ubuntu-24.04">Ubuntu 24.04</SelectItem>
              <SelectItem value="ubuntu-22.04">Ubuntu 22.04</SelectItem>
              <SelectItem value="debian-12">Debian 12</SelectItem>
              <SelectItem value="almalinux-9">AlmaLinux 9</SelectItem>
              <SelectItem value="wordpress">WordPress</SelectItem>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Region</label>
            <Select {...form.register("region")}>
              <SelectItem value="Nigeria">Nigeria</SelectItem>
              <SelectItem value="us-east-1">US East (N. Virginia)</SelectItem>
              <SelectItem value="eu-west-1">EU West (Ireland)</SelectItem>
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-text">Pay with</label>
          <Select {...form.register("payWith")}>
            <SelectItem value="wallet">Wallet balance</SelectItem>
            <SelectItem value="checkout">Paystack checkout</SelectItem>
          </Select>
        </div>
        <Button type="submit" disabled={createInstance.isPending} className="w-full">
          {createInstance.isPending ? "Creating…" : "Create instance"}
        </Button>
      </form>
    </Page>
  )
}

function SelectItem({ children, value }: { children: React.ReactNode; value: string }) {
  return <option value={value}>{children}</option>
}
