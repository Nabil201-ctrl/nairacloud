"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useCreateInstance } from "@/features/instances/instances"
import { usePlans, type Plan } from "@/features/plans/plans"

const createInstanceSchema = z.object({
  planId: z.string().min(1, "Select a plan"),
  hostname: z.string().min(1, "Enter a hostname"),
  image: z.enum(["ubuntu-22.04", "ubuntu-24.04", "debian-12", "almalinux-9", "wordpress"]),
  imageType: z.enum(["os", "app"]),
  region: z.string().min(1, "Select a region"),
  payWith: z.literal("checkout"),
})

export default function NewInstancePage() {
  const router = useRouter()
  const createInstance = useCreateInstance()
  const { data: plans = [] } = usePlans()

  const form = useForm<z.infer<typeof createInstanceSchema>>({
    resolver: zodResolver(createInstanceSchema),
    defaultValues: {
      planId: "",
      hostname: "",
      image: "ubuntu-24.04",
      imageType: "os",
      region: "Nigeria",
      payWith: "checkout",
    },
  })

  const onSubmit = async (values: z.infer<typeof createInstanceSchema>) => {
    try {
      await createInstance.mutateAsync(values)
      toast.success("Instance creation started")
      router.push("/dashboard/instances")
    } catch {
      // error toast handled by mutation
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
            <Controller
              name="planId"
              control={form.control}
              render={({ field }) => (
                <Select value={field.value ?? null} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((p: Plan) => {
                      const docker = p.capSet === "docker" || p.capSet === "full"
                      return (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} — ₦{p.priceNgn}
                          {docker ? " · Docker" : " · No Docker"}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              )}
            />
            {form.formState.errors.planId && (
              <span className="text-xs text-destructive">{form.formState.errors.planId.message}</span>
            )}
            {(() => {
              const selected = plans.find((p) => p.id === form.watch("planId"))
              if (!selected) return null
              const docker = selected.capSet === "docker" || selected.capSet === "full"
              return (
                <span className="text-xs text-text-muted">
                  {docker
                    ? "Docker-enabled plan — scheduled onto a Docker-pool node."
                    : "No nested Docker — scheduled onto a no-Docker node."}
                </span>
              )
            })()}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Image</label>
            <Controller
              name="image"
              control={form.control}
              render={({ field }) => (
                <Select value={field.value ?? null} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select an image" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ubuntu-24.04">Ubuntu 24.04</SelectItem>
                    <SelectItem value="ubuntu-22.04">Ubuntu 22.04</SelectItem>
                    <SelectItem value="debian-12">Debian 12</SelectItem>
                    <SelectItem value="almalinux-9">AlmaLinux 9</SelectItem>
                    <SelectItem value="wordpress">WordPress</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-text">Region</label>
            <Controller
              name="region"
              control={form.control}
              render={({ field }) => (
                <Select value={field.value ?? null} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a region" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Nigeria">Nigeria</SelectItem>
                    <SelectItem value="us-east-1">US East (N. Virginia)</SelectItem>
                    <SelectItem value="eu-west-1">EU West (Ireland)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-text">Pay with</label>
          <Controller
            name="payWith"
            control={form.control}
            render={({ field }) => (
              <Select value={field.value ?? null} onValueChange={field.onChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select payment method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="checkout">Paystack checkout</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
          <span className="text-xs text-text-muted">
            Wallet balance isn't available yet — instances are provisioned after a successful Paystack checkout.
          </span>
        </div>
        <Button type="submit" disabled={createInstance.isPending} className="w-full">
          {createInstance.isPending ? "Creating…" : "Create instance"}
        </Button>
      </form>
    </Page>
  )
}
