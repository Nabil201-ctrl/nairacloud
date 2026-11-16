import { createDashboardMetadata } from "@/lib/metadata"
import { AdminGuard } from "@/components/app-shell/admin-guard"
import { useDomainRequestsList, useApproveDomainRequest, useRejectDomainRequest, DomainRequest } from "@/features/instances/instances"
import { useViewer } from "@/features/auth/session"
import { Page, PageHeader } from "@/components/app-shell/page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"

export const metadata = createDashboardMetadata(
  "Domain requests",
  "Review and approve domain cap raise requests from customers",
  "/dashboard/admin/domain-requests",
)

export default function AdminDomainRequestsPage() {
  const { data: viewer } = useViewer()
  const isAdmin = (viewer as any)?.role === "ADMIN"

  const { data, isLoading } = useDomainRequestsList("pending")
  const approve = useApproveDomainRequest()
  const reject = useRejectDomainRequest()

  const requests = data?.items ?? []

  if (isLoading) {
    return (
      <Page>
        <PageHeader title="Domain requests" />
        <div className="p-6 text-muted-foreground">Loading requests…</div>
      </Page>
    )
  }

  const handleApprove = async (id: string) => {
    try {
      await approve.mutateAsync({ id, note: "Approved via admin dashboard" })
      toast.success("Domain request approved")
    } catch {
      toast.error("Failed to approve domain request")
    }
  }

  const handleReject = async (id: string) => {
    try {
      await reject.mutateAsync({ id, note: "Rejected via admin dashboard" })
      toast.success("Domain request rejected")
    } catch {
      toast.error("Failed to reject domain request")
    }
  }

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
  }

  return (
    <Page>
      <AdminGuard>
        <PageHeader
          title="Domain requests"
          description="Review and approve domain cap raise requests from customers"
        />
        <div className="p-6">
          {!isAdmin && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-md text-red-900 text-sm">
              Admin access required. You do not have permission to view this page.
            </div>
          )}
          {isAdmin && (
            <>
              <div className="mb-6 flex min-w-0 flex-wrap items-center gap-4">
                <Input
                  placeholder="Filter by status…"
                  className="w-64"
                  disabled
                  title="Filtering coming soon"
                />
                <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                  Refresh
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border/60">
                      <th className="pb-3 font-medium text-foreground">Instance</th>
                      <th className="pb-3 font-medium text-foreground">Requested domains</th>
                      <th className="pb-3 font-medium text-foreground">Amount</th>
                      <th className="pb-3 font-medium text-foreground">Requested by</th>
                      <th className="pb-3 font-medium text-foreground">Requested at</th>
                      <th className="pb-3 font-medium text-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-muted-foreground">
                          No pending domain requests.
                        </td>
                      </tr>
                    ) : (
                      requests.map((req: DomainRequest) => (
                        <tr key={req.id} className="border-b border-border/60 hover:bg-muted/50">
                          <td className="p-3 min-w-0">
                            <span className="font-mono text-sm text-foreground">{req.hostname}</span>
                            <p className="text-xs text-muted-foreground">{req.instanceId}</p>
                          </td>
                          <td className="p-3 min-w-0">
                            {req.requestedDomains.map((d, i) => (
                              <span key={i} className="font-mono text-sm text-foreground">{d}</span>
                            ))}
                          </td>
                          <td className="p-3 text-sm text-foreground">
                            {req.amount} more
                          </td>
                          <td className="p-3 min-w-0">
                            <span className="font-mono text-sm text-foreground">{req.userId}</span>
                          </td>
                          <td className="p-3">
                            <span className="text-xs text-muted-foreground">
                              {formatDate(req.createdAt)}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => handleApprove(req.id)}
                                disabled={approve.isPending}
                                className="bg-green-600 hover:bg-green-700 text-white"
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleReject(req.id)}
                                disabled={reject.isPending}
                              >
                                Reject
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </AdminGuard>
    </Page>
  )
}
