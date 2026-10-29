// "use client";
// 
// import { useEffect, useMemo, useState } from "react";
// import { toast } from "sonner";
// import {
//   ArrowsClockwise,
//   Package,
//   Plus,
//   RocketLaunch,
//   Trash,
// } from "@phosphor-icons/react";
// import {
//   PageHead,
//   Pill,
//   RTable,
//   Field,
//   TableSkeleton,
//   inputCls,
//   selectCls,
//   btnGhost,
//   btnPrimary,
// } from "@/components/ui";
// import { Modal } from "@/components/modal";
// import { api } from "@/lib/api";
// 
// type AppStatus = "DRAFT" | "ACTIVE" | "DISABLED";
// type AppCategory = "support" | "dev-tool" | "ai" | "website";
// 
// type App = {
//   id: string;
//   slug: string;
//   name: string;
//   category: AppCategory;
//   icon?: string | null;
//   description?: string | null;
//   dockerCompose?: string | null;
//   minRam: number;
//   recommendedRam: number;
//   minDisk: number;
//   defaultPort: number;
//   envVars?: unknown[];
//   dependencies?: unknown[];
//   status: AppStatus;
// };
// 
// type Plan = { id: string; name: string; ramMb: number; status: string; priceNgn: number };
// 
// type AppForm = {
//   name: string;
//   slug: string;
//   category: AppCategory;
//   icon: string;
//   description: string;
//   dockerCompose: string;
//   minRam: number;
//   recommendedRam: number;
//   minDisk: number;
//   defaultPort: number;
//   dependenciesJson: string;
//   envVarsJson: string;
//   status: AppStatus;
// };
// 
// const EMPTY: AppForm = {
//   name: "",
//   slug: "",
//   category: "dev-tool",
//   icon: "",
//   description: "",
//   dockerCompose: "",
//   minRam: 1024,
//   recommendedRam: 2048,
//   minDisk: 20,
//   defaultPort: 80,
//   dependenciesJson: "[]",
//   envVarsJson: "[]",
//   status: "DRAFT",
// };
// 
// function toForm(app: App): AppForm {
//   return {
//     name: app.name,
//     slug: app.slug,
//     category: app.category,
//     icon: app.icon ?? "",
//     description: app.description ?? "",
//     dockerCompose: app.dockerCompose ?? "",
//     minRam: app.minRam,
//     recommendedRam: app.recommendedRam,
//     minDisk: app.minDisk,
//     defaultPort: app.defaultPort,
//     dependenciesJson: JSON.stringify(app.dependencies ?? [], null, 2),
//     envVarsJson: JSON.stringify(app.envVars ?? [], null, 2),
//     status: app.status,
//   };
// }
// 
// function parseJsonField(raw: string, label: string): unknown[] {
//   const trimmed = raw.trim() || "[]";
//   try {
//     const v = JSON.parse(trimmed);
//     if (!Array.isArray(v)) throw new Error("must be an array");
//     return v;
//   } catch {
//     throw new Error(`${label} must be valid JSON array`);
//   }
// }
// 
// function statusTone(status: AppStatus) {
//   if (status === "ACTIVE") return "accent" as const;
//   if (status === "DRAFT") return "warn" as const;
//   return "muted" as const;
// }
// 
// export default function MarketplaceAdminPage() {
//   const [apps, setApps] = useState<App[]>([]);
//   const [plans, setPlans] = useState<Plan[]>([]);
//   const [loading, setLoading] = useState(true);
//   const [q, setQ] = useState("");
//   const [statusFilter, setStatusFilter] = useState<"all" | AppStatus>("all");
//   const [creating, setCreating] = useState(false);
//   const [createDraft, setCreateDraft] = useState<AppForm>({ ...EMPTY });
//   const [edit, setEdit] = useState<App | null>(null);
//   const [draft, setDraft] = useState<AppForm | null>(null);
//   const [testApp, setTestApp] = useState<App | null>(null);
//   const [testPlanId, setTestPlanId] = useState("");
//   const [busy, setBusy] = useState(false);
// 
//   const load = async () => {
//     try {
//       const [a, p] = await Promise.all([
//         api().get("/v1/admin/apps") as Promise<App[]>,
//         api().get("/v1/admin/plans") as Promise<Plan[]>,
//       ]);
//       setApps(a ?? []);
//       setPlans((p ?? []).filter((x) => x.status === "ACTIVE"));
//     } catch {
//       toast.error("Failed to load marketplace apps");
//     } finally {
//       setLoading(false);
//     }
//   };
// 
//   useEffect(() => {
//     void load();
//   }, []);
// 
//   const filtered = useMemo(() => {
//     return apps.filter((a) => {
//       const matchQ =
//         !q ||
//         a.name.toLowerCase().includes(q.toLowerCase()) ||
//         a.slug.toLowerCase().includes(q.toLowerCase());
//       const matchS = statusFilter === "all" || a.status === statusFilter;
//       return matchQ && matchS;
//     });
//   }, [apps, q, statusFilter]);
// 
//   const createApp = async () => {
//     if (!createDraft.name.trim()) return toast.error("Name is required");
//     setBusy(true);
//     try {
//       const dependencies = parseJsonField(createDraft.dependenciesJson, "Dependencies");
//       const envVars = parseJsonField(createDraft.envVarsJson, "Env vars");
//       await api().post("/v1/admin/apps", {
//         name: createDraft.name.trim(),
//         slug: createDraft.slug.trim() || undefined,
//         category: createDraft.category,
//         icon: createDraft.icon.trim() || undefined,
//         description: createDraft.description.trim() || undefined,
//         dockerCompose: createDraft.dockerCompose.trim() || undefined,
//         minRam: Number(createDraft.minRam) || 1024,
//         recommendedRam: Number(createDraft.recommendedRam) || 2048,
//         minDisk: Number(createDraft.minDisk) || 20,
//         defaultPort: Number(createDraft.defaultPort) || 80,
//         dependencies,
//         envVars,
//         status: createDraft.status,
//       });
//       toast.success("App created as draft — test deploy before publishing");
//       setCreating(false);
//       setCreateDraft({ ...EMPTY });
//       await load();
//     } catch (err) {
//       toast.error(err instanceof Error ? err.message : "Create failed");
//     } finally {
//       setBusy(false);
//     }
//   };
// 
//   const saveApp = async () => {
//     if (!edit || !draft) return;
//     setBusy(true);
//     try {
//       const dependencies = parseJsonField(draft.dependenciesJson, "Dependencies");
//       const envVars = parseJsonField(draft.envVarsJson, "Env vars");
//       await api().patch(`/v1/admin/apps/${edit.id}`, {
//         name: draft.name.trim(),
//         category: draft.category,
//         icon: draft.icon.trim(),
//         description: draft.description.trim(),
//         dockerCompose: draft.dockerCompose,
//         minRam: Number(draft.minRam) || 1024,
//         recommendedRam: Number(draft.recommendedRam) || 2048,
//         minDisk: Number(draft.minDisk) || 20,
//         defaultPort: Number(draft.defaultPort) || 80,
//         dependencies,
//         envVars,
//         status: draft.status,
//       });
//       toast.success(`${draft.name} updated`);
//       setEdit(null);
//       setDraft(null);
//       await load();
//     } catch (err) {
//       toast.error(err instanceof Error ? err.message : "Update failed");
//     } finally {
//       setBusy(false);
//     }
//   };
// 
//   const setStatus = async (app: App, status: AppStatus) => {
//     try {
//       await api().patch(`/v1/admin/apps/${app.id}`, { status });
//       toast.success(
//         status === "ACTIVE"
//           ? `${app.name} published to marketplace`
//           : status === "DRAFT"
//             ? `${app.name} moved back to draft`
//             : `${app.name} disabled`,
//       );
//       await load();
//     } catch (err) {
//       toast.error(err instanceof Error ? err.message : "Status update failed");
//     }
//   };
// 
//   const removeApp = async (app: App) => {
//     if (!window.confirm(`Delete ${app.name}? Prefer Disable if clusters exist.`)) return;
//     try {
//       await api().del(`/v1/admin/apps/${app.id}`);
//       toast.success("App deleted");
//       await load();
//     } catch (err) {
//       toast.error(err instanceof Error ? err.message : "Delete failed");
//     }
//   };
// 
//   const runTestDeploy = async () => {
//     if (!testApp || !testPlanId) return toast.error("Pick a plan");
//     setBusy(true);
//     try {
//       const res = (await api().post(`/v1/admin/apps/${testApp.id}/test-deploy`, {
//         planId: testPlanId,
//       })) as { cluster?: { id?: string } };
//       toast.success(`Test cluster queued for ${testApp.name}`, {
//         description: res.cluster?.id ? `cluster ${res.cluster.id}` : undefined,
//       });
//       setTestApp(null);
//       setTestPlanId("");
//     } catch (err) {
//       toast.error(err instanceof Error ? err.message : "Test deploy failed");
//     } finally {
//       setBusy(false);
//     }
//   };
// 
//   const formFields = (
//     value: AppForm,
//     onChange: (patch: Partial<AppForm>) => void,
//     opts?: { lockSlug?: boolean },
//   ) => (
//     <div className="space-y-4">
//       <div className="grid grid-cols-2 gap-4">
//         <Field label="Name">
//           <input
//             className={inputCls}
//             value={value.name}
//             onChange={(e) => onChange({ name: e.target.value })}
//           />
//         </Field>
//         <Field label="Slug">
//           <input
//             className={inputCls}
//             value={value.slug}
//             disabled={opts?.lockSlug}
//             onChange={(e) => onChange({ slug: e.target.value })}
//             placeholder="auto from name"
//           />
//         </Field>
//         <Field label="Category">
//           <select
//             className={selectCls}
//             value={value.category}
//             onChange={(e) => onChange({ category: e.target.value as AppCategory })}
//           >
//             <option value="support">support</option>
//             <option value="dev-tool">dev-tool</option>
//             <option value="ai">ai</option>
//             <option value="website">website</option>
//           </select>
//         </Field>
//         <Field label="Status">
//           <select
//             className={selectCls}
//             value={value.status}
//             onChange={(e) => onChange({ status: e.target.value as AppStatus })}
//           >
//             <option value="DRAFT">DRAFT (test only)</option>
//             <option value="ACTIVE">ACTIVE (live)</option>
//             <option value="DISABLED">DISABLED</option>
//           </select>
//         </Field>
//         <Field label="Min RAM (MB)">
//           <input
//             type="number"
//             className={inputCls}
//             value={value.minRam}
//             onChange={(e) => onChange({ minRam: Number(e.target.value) || 0 })}
//           />
//         </Field>
//         <Field label="Recommended RAM (MB)">
//           <input
//             type="number"
//             className={inputCls}
//             value={value.recommendedRam}
//             onChange={(e) => onChange({ recommendedRam: Number(e.target.value) || 0 })}
//           />
//         </Field>
//         <Field label="Min disk (GB)">
//           <input
//             type="number"
//             className={inputCls}
//             value={value.minDisk}
//             onChange={(e) => onChange({ minDisk: Number(e.target.value) || 0 })}
//           />
//         </Field>
//         <Field label="Default port">
//           <input
//             type="number"
//             className={inputCls}
//             value={value.defaultPort}
//             onChange={(e) => onChange({ defaultPort: Number(e.target.value) || 0 })}
//           />
//         </Field>
//       </div>
//       <Field label="Icon URL">
//         <input
//           className={inputCls}
//           value={value.icon}
//           onChange={(e) => onChange({ icon: e.target.value })}
//         />
//       </Field>
//       <Field label="Description">
//         <textarea
//           className={inputCls}
//           rows={3}
//           value={value.description}
//           onChange={(e) => onChange({ description: e.target.value })}
//         />
//       </Field>
//       <Field label="docker-compose YAML">
//         <textarea
//           className={`${inputCls} font-mono text-xs`}
//           rows={8}
//           value={value.dockerCompose}
//           onChange={(e) => onChange({ dockerCompose: e.target.value })}
//         />
//       </Field>
//       <Field label="Dependencies (JSON array)">
//         <textarea
//           className={`${inputCls} font-mono text-xs`}
//           rows={5}
//           value={value.dependenciesJson}
//           onChange={(e) => onChange({ dependenciesJson: e.target.value })}
//         />
//       </Field>
//       <Field label="Env vars (JSON array)">
//         <textarea
//           className={`${inputCls} font-mono text-xs`}
//           rows={4}
//           value={value.envVarsJson}
//           onChange={(e) => onChange({ envVarsJson: e.target.value })}
//         />
//       </Field>
//     </div>
//   );
// 
//   return (
//     <div className="space-y-6">
//       <PageHead
//         title="App Marketplace"
//         sub="Create apps as DRAFT, test-deploy them, then publish to ACTIVE for customers."
//         actions={
//           <div className="flex flex-wrap items-center gap-2">
//             <button type="button" onClick={() => setCreating(true)} className={btnPrimary}>
//               <Plus size={14} weight="bold" />
//               <span>New App</span>
//             </button>
//             <button
//               type="button"
//               onClick={() => {
//                 setLoading(true);
//                 void load();
//               }}
//               className={btnGhost}
//             >
//               <ArrowsClockwise size={14} className={loading ? "animate-spin" : ""} />
//               <span className="hidden sm:inline">Refresh</span>
//             </button>
//           </div>
//         }
//       />
// 
//       <div className="flex flex-wrap items-center gap-2">
//         <input
//           className={`${inputCls} max-w-xs`}
//           placeholder="Search name or slug…"
//           value={q}
//           onChange={(e) => setQ(e.target.value)}
//         />
//         {(["all", "DRAFT", "ACTIVE", "DISABLED"] as const).map((s) => (
//           <button
//             key={s}
//             type="button"
//             onClick={() => setStatusFilter(s)}
//             className={`rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${
//               statusFilter === s
//                 ? "border-accent bg-accent/10 text-accent"
//                 : "border-border/70 text-text-muted hover:text-text"
//             }`}
//           >
//             {s}
//           </button>
//         ))}
//       </div>
// 
//       {loading ? (
//         <TableSkeleton rows={6} cols={6} />
//       ) : filtered.length === 0 ? (
//         <div className="rounded-xl border border-dashed border-border/80 px-6 py-14 text-center">
//           <Package size={36} className="mx-auto mb-3 text-text-muted/60" />
//           <p className="text-sm text-text-muted">No apps match this filter.</p>
//         </div>
//       ) : (
//         <RTable
//           head={["App", "Category", "RAM", "Port", "Status", "Actions"]}
//           rows={filtered.map((app) => [
//             {
//               v: (
//                 <div className="flex min-w-0 items-center gap-3">
//                   <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/70 bg-surface">
//                     {app.icon ? (
//                       // eslint-disable-next-line @next/next/no-img-element
//                       <img src={app.icon} alt="" className="h-5 w-5 object-contain" />
//                     ) : (
//                       <Package size={14} />
//                     )}
//                   </div>
//                   <div className="min-w-0">
//                     <p className="truncate font-mono text-sm font-bold text-text">{app.name}</p>
//                     <p className="truncate text-[11px] text-text-muted">{app.slug}</p>
//                   </div>
//                 </div>
//               ),
//             },
//             { v: <span className="font-mono text-xs text-text-muted">{app.category}</span> },
//             {
//               v: (
//                 <span className="font-mono text-xs text-text">
//                   {app.minRam / 1024}–{app.recommendedRam / 1024} GB
//                 </span>
//               ),
//             },
//             { v: <span className="font-mono text-xs text-text">{app.defaultPort}</span> },
//             {
//               v: (
//                 <Pill tone={statusTone(app.status)} dot>
//                   {app.status}
//                 </Pill>
//               ),
//             },
//             {
//               v: (
//                 <div className="flex flex-wrap gap-1.5">
//                   <button
//                     type="button"
//                     className={btnGhost}
//                     onClick={() => {
//                       setEdit(app);
//                       setDraft(toForm(app));
//                     }}
//                   >
//                     Edit
//                   </button>
//                   <button
//                     type="button"
//                     className={btnGhost}
//                     onClick={() => {
//                       setTestApp(app);
//                       setTestPlanId(plans[0]?.id ?? "");
//                     }}
//                   >
//                     <RocketLaunch size={12} />
//                     Test
//                   </button>
//                   {app.status !== "ACTIVE" ? (
//                     <button
//                       type="button"
//                       className={btnGhost}
//                       onClick={() => void setStatus(app, "ACTIVE")}
//                     >
//                       Publish
//                     </button>
//                   ) : (
//                     <button
//                       type="button"
//                       className={btnGhost}
//                       onClick={() => void setStatus(app, "DRAFT")}
//                     >
//                       Unpublish
//                     </button>
//                   )}
//                   {app.status !== "DISABLED" ? (
//                     <button
//                       type="button"
//                       className={btnGhost}
//                       onClick={() => void setStatus(app, "DISABLED")}
//                     >
//                       Disable
//                     </button>
//                   ) : null}
//                   <button type="button" className={btnGhost} onClick={() => void removeApp(app)}>
//                     <Trash size={12} />
//                   </button>
//                 </div>
//               ),
//             },
//           ])}
//         />
//       )}
// 
//       <Modal
//         open={creating}
//         onClose={() => setCreating(false)}
//         title="New marketplace app"
//         maxWidth="max-w-3xl"
//         footer={
//           <div className="flex justify-end gap-2">
//             <button type="button" className={btnGhost} onClick={() => setCreating(false)}>
//               Cancel
//             </button>
//             <button type="button" className={btnPrimary} disabled={busy} onClick={() => void createApp()}>
//               Create draft
//             </button>
//           </div>
//         }
//       >
//         {formFields(createDraft, (patch) => setCreateDraft((d) => ({ ...d, ...patch })))}
//       </Modal>
// 
//       <Modal
//         open={!!edit && !!draft}
//         onClose={() => {
//           setEdit(null);
//           setDraft(null);
//         }}
//         title={edit ? `Edit ${edit.name}` : "Edit app"}
//         maxWidth="max-w-3xl"
//         footer={
//           <div className="flex justify-end gap-2">
//             <button
//               type="button"
//               className={btnGhost}
//               onClick={() => {
//                 setEdit(null);
//                 setDraft(null);
//               }}
//             >
//               Cancel
//             </button>
//             <button type="button" className={btnPrimary} disabled={busy} onClick={() => void saveApp()}>
//               Save
//             </button>
//           </div>
//         }
//       >
//         {draft
//           ? formFields(draft, (patch) => setDraft((d) => (d ? { ...d, ...patch } : d)), {
//               lockSlug: true,
//             })
//           : null}
//       </Modal>
// 
//       <Modal
//         open={!!testApp}
//         onClose={() => {
//           setTestApp(null);
//           setTestPlanId("");
//         }}
//         title={testApp ? `Test deploy · ${testApp.name}` : "Test deploy"}
//         footer={
//           <div className="flex justify-end gap-2">
//             <button
//               type="button"
//               className={btnGhost}
//               onClick={() => {
//                 setTestApp(null);
//                 setTestPlanId("");
//               }}
//             >
//               Cancel
//             </button>
//             <button
//               type="button"
//               className={btnPrimary}
//               disabled={busy || !testPlanId}
//               onClick={() => void runTestDeploy()}
//             >
//               Queue test cluster
//             </button>
//           </div>
//         }
//       >
//         <p className="mb-4 text-sm text-text-muted">
//           Provisions a cluster for your admin account. Works while the app is still DRAFT.
//         </p>
//         <Field label="Plan">
//           <select
//             className={selectCls}
//             value={testPlanId}
//             onChange={(e) => setTestPlanId(e.target.value)}
//           >
//             <option value="">Select plan…</option>
//             {plans.map((p) => (
//               <option key={p.id} value={p.id}>
//                 {p.name} · {p.ramMb / 1024} GB
//                 {testApp && p.ramMb < testApp.minRam ? " (below min RAM)" : ""}
//               </option>
//             ))}
//           </select>
//         </Field>
//       </Modal>
//     </div>
//   );
// }
