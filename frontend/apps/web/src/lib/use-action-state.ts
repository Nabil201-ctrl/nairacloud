"use client"

import { useCallback, useRef, useState } from "react"

/**
 * React 18 polyfill for useActionState (React 19).
 * Wraps a server action (prevState, formData) => Promise<State> with
 * useState + pending tracking. Returns [state, formAction, isPending].
 * formAction can be passed to <form action={formAction}> in Next.js 14.
 */
export function useActionState<T>(
  action: (prevState: T, formData: FormData) => Promise<T>,
  initialState: T
): [T, (formData: FormData) => Promise<void>, boolean] {
  const [state, setState] = useState<T>(initialState)
  const [pending, setPending] = useState(false)
  const actionRef = useRef(action)
  actionRef.current = action

  const formAction = useCallback(
    async (formData: FormData) => {
      setPending(true)
      try {
        const result = await actionRef.current(state, formData)
        setState(result)
      } finally {
        setPending(false)
      }
    },
    [state]
  )

  return [state, formAction, pending]
}
