"use client";

import { toast } from "sonner";
import { errorMessage, errorReference } from "./errors";

export function notifyError(error: unknown, fallback = "Something went wrong. Please try again.") {
  toast.error(errorMessage(error, fallback), {
    description: errorReference(error),
  });
}
