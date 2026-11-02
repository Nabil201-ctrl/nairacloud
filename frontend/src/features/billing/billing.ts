import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

/** Wallet */
export const walletTransactionSchema = z.object({
  id: z.string(),
  amount: z.number(),
  type: z.enum(["CREDIT", "DEBIT"]),
  status: z.string(),
  reference: z.string().nullable(),
  description: z.string().nullable(),
  date: z.string(),
})

export type WalletTransaction = z.infer<typeof walletTransactionSchema>

export const walletSchema = z.object({
  balance: z.number(),
  transactions: z.array(walletTransactionSchema),
})

export type Wallet = z.infer<typeof walletSchema>

export const walletKeys = {
  all: ["wallet"] as const,
  current: () => [...walletKeys.all, "current"] as const,
}

export const walletQuery = () =>
  queryOptions({
    queryKey: walletKeys.current(),
    queryFn: () => apiFetch<Wallet>("/v1/billing/wallet", { schema: walletSchema }),
    staleTime: 60_000,
  })

export function useWallet() {
  return useQuery(walletQuery())
}

export const fundWalletSchema = z.object({
  amount: z.number().positive(),
})

export type FundWalletInput = z.infer<typeof fundWalletSchema>

export const fundWalletResponseSchema = z.object({
  checkoutUrl: z.string(),
  reference: z.string(),
})

export type FundWalletResponse = z.infer<typeof fundWalletResponseSchema>

export function useFundWallet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: FundWalletInput) =>
      apiFetch<FundWalletResponse>("/v1/billing/wallet/fund", {
        method: "POST",
        json: input,
        schema: fundWalletResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

export const verifyWalletSchema = z.object({
  reference: z.string(),
})

export type VerifyWalletInput = z.infer<typeof verifyWalletSchema>

export const verifyWalletResponseSchema = z.object({
  status: z.string(),
  balance: z.number(),
})

export type VerifyWalletResponse = z.infer<typeof verifyWalletResponseSchema>

export function useVerifyWallet() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: VerifyWalletInput) =>
      apiFetch<VerifyWalletResponse>("/v1/billing/wallet/verify", {
        method: "POST",
        json: input,
        schema: verifyWalletResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

/** Checkout */
export const checkoutSchema = z.object({
  instanceId: z.string(),
})

export type CheckoutInput = z.infer<typeof checkoutSchema>

export const checkoutResponseSchema = z.object({
  authorization_url: z.string(),
  access_code: z.string(),
  reference: z.string(),
  publicKey: z.string().nullable(),
})

export type CheckoutResponse = z.infer<typeof checkoutResponseSchema>

export function useCheckout() {
  return useMutation({
    mutationFn: (input: CheckoutInput) =>
      apiFetch<CheckoutResponse>("/v1/billing/checkout", {
        method: "POST",
        json: input,
        schema: checkoutResponseSchema,
      }),
  })
}

/** Subscriptions */
export const subscriptionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  instanceId: z.string(),
  planId: z.string(),
  status: z.string(),
  nextBillingDate: z.string().nullable(),
  graceEndsAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  plan: z
    .object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      cpu: z.number(),
      ramMb: z.number(),
      storageGb: z.number(),
      priceNgn: z.number(),
      status: z.string(),
      sortOrder: z.number().nullable(),
    })
    .nullable(),
  instance: z
    .object({
      id: z.string(),
      hostname: z.string(),
      image: z.string().optional(),
      status: z.string(),
      ip: z.string().nullable().optional(),
    })
    .nullable(),
})

export type Subscription = z.infer<typeof subscriptionSchema>

export const subscriptionListSchema = z.array(subscriptionSchema)

export type SubscriptionList = z.infer<typeof subscriptionListSchema>

export const subscriptionKeys = {
  all: ["subscriptions"] as const,
  list: () => [...subscriptionKeys.all, "list"] as const,
  detail: (id: string) => [...subscriptionKeys.all, "detail", id] as const,
}

export const subscriptionsQuery = () =>
  queryOptions({
    queryKey: subscriptionKeys.list(),
    queryFn: () => apiFetch<SubscriptionList>("/v1/billing/subscriptions", { schema: subscriptionListSchema }),
    staleTime: 60_000,
  })

export function useSubscriptions() {
  return useQuery(subscriptionsQuery())
}

export const subscriptionQuery = (id: string) =>
  queryOptions({
    queryKey: subscriptionKeys.detail(id),
    queryFn: () => apiFetch<Subscription>(`/v1/billing/subscriptions/${id}`, { schema: subscriptionSchema }),
    enabled: Boolean(id),
  })

export function useSubscription(id: string) {
  return useQuery(subscriptionQuery(id))
}

export const subscriptionUpdateSchema = z.object({
  action: z.enum(["cancel", "upgrade", "downgrade"]),
})

export type SubscriptionUpdateInput = z.infer<typeof subscriptionUpdateSchema>

export const subscriptionUpdateResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export type SubscriptionUpdateResponse = z.infer<typeof subscriptionUpdateResponseSchema>

export function useUpdateSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: SubscriptionUpdateInput["action"] }) =>
      apiFetch<SubscriptionUpdateResponse>(`/v1/billing/subscriptions/${id}`, {
        method: "PATCH",
        json: { action },
        schema: subscriptionUpdateResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.all })
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: walletKeys.all })
    },
  })
}

/** Invoices */
export const invoiceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  subscriptionId: z.string().nullable(),
  paymentId: z.string().nullable(),
  amountNgn: z.number(),
  currency: z.string(),
  status: z.string(),
  dueDate: z.string(),
  paidAt: z.string().nullable(),
  pdfUrl: z.string().nullable(),
  number: z.string(),
  createdAt: z.string(),
})

export type Invoice = z.infer<typeof invoiceSchema>

export const invoiceListSchema = z.object({
  items: z.array(invoiceSchema),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
})

export type InvoiceList = z.infer<typeof invoiceListSchema>

export const invoiceKeys = {
  all: ["invoices"] as const,
  list: () => [...invoiceKeys.all, "list"] as const,
  detail: (id: string) => [...invoiceKeys.all, "detail", id] as const,
}

export const invoicesQuery = () =>
  queryOptions({
    queryKey: invoiceKeys.list(),
    queryFn: () => apiFetch<InvoiceList>("/v1/billing/invoices", { schema: invoiceListSchema }),
    staleTime: 60_000,
  })

export function useInvoices() {
  return useQuery(invoicesQuery())
}

export const invoiceQuery = (id: string) =>
  queryOptions({
    queryKey: invoiceKeys.detail(id),
    queryFn: () => apiFetch<Invoice>(`/v1/billing/invoices/${id}`, { schema: invoiceSchema }),
    enabled: Boolean(id),
  })

export function useInvoice(id: string) {
  return useQuery(invoiceQuery(id))
}

export const invoicePdfSchema = z.object({
  number: z.string(),
  amountNgn: z.number(),
  status: z.string(),
  dueDate: z.string(),
  paidAt: z.string(),
  html: z.string().nullable(),
})

export type InvoicePdf = z.infer<typeof invoicePdfSchema>

export function useInvoicePdf() {
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<InvoicePdf>(`/v1/billing/invoices/${id}/pdf`, {
        schema: invoicePdfSchema,
      }),
  })
}

/** Payment methods */
export const paymentMethodSchema = z.object({
  id: z.string(),
  last4: z.string().nullable(),
  cardType: z.string().nullable(),
  bank: z.string().nullable(),
  expMonth: z.string().nullable(),
  expYear: z.string().nullable(),
  isDefault: z.boolean().nullable(),
  createdAt: z.string(),
})

export type PaymentMethod = z.infer<typeof paymentMethodSchema>

export const paymentMethodListSchema = z.array(paymentMethodSchema)

export type PaymentMethodList = z.infer<typeof paymentMethodListSchema>

export const paymentMethodKeys = {
  all: ["payment-methods"] as const,
  list: () => [...paymentMethodKeys.all, "list"] as const,
}

export const paymentMethodsQuery = () =>
  queryOptions({
    queryKey: paymentMethodKeys.list(),
    queryFn: () => apiFetch<PaymentMethodList>("/v1/billing/payment-methods", { schema: paymentMethodListSchema }),
    staleTime: 60_000,
  })

export function usePaymentMethods() {
  return useQuery(paymentMethodsQuery())
}

export const deletePaymentMethodResponseSchema = z.object({
  message: z.string(),
})

export function useDeletePaymentMethod() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`/v1/billing/payment-methods/${id}`, {
        method: "DELETE",
        schema: deletePaymentMethodResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: paymentMethodKeys.all })
    },
  })
}

/** Paystack retry */
export const paystackRetryResponseSchema = z.object({
  received: z.boolean().optional(),
  status: z.string().optional(),
})

export function usePaystackRetry() {
  return useMutation({
    mutationFn: (reference: string) =>
      apiFetch<z.infer<typeof paystackRetryResponseSchema>>("/v1/billing/paystack/retry", {
        method: "POST",
        json: { reference },
        schema: paystackRetryResponseSchema,
      }),
  })
}
