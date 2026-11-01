"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

type SecondaryButtonProps = React.ComponentPropsWithRef<typeof Button>

export function SecondaryButton(props: SecondaryButtonProps) {
  return <Button variant="outline" size="sm" {...props} />
}
