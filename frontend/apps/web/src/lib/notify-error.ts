import { toast } from "sonner"
import { errorMessage } from "@/lib/errors"

export function notifyError(err: unknown, fallback: string) {
  const message = errorMessage(err, fallback)
  toast.error(message)
}
