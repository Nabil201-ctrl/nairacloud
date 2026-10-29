// import type { Metadata } from "next";
// import Link from "next/link";
// import { notFound } from "next/navigation";
// import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
// import { Button } from "@nairacloud/ui";
// import { FadeIn } from "@/components/marketing/motion";
// import { FrameSection } from "@/components/marketing/primitives";
// import {
//   PLATFORMS,
//   PLATFORM_CATEGORY_LABEL,
//   allManagedCostUsd,
//   platformBySlug,
//   ramLabel,
//   requiredServicesLabel,
// } from "@/lib/catalog";
// 
// type Props = { params: { slug: string } };
// 
// export function generateStaticParams() {
//   return PLATFORMS.map((p) => ({ slug: p.slug }));
// }
// 
// export function generateMetadata({ params }: Props): Metadata {
//   const app = platformBySlug(params.slug);
//   if (!app) return { title: "App" };
//   return {
//     title: app.name,
//     description: app.description,
//     alternates: { canonical: `/marketplace/${app.slug}` },
//   };
// }
// 
// export default function MarketplaceAppPage({ params }: Props) {
//   const app = platformBySlug(params.slug);
//   if (!app) notFound();
// 
//   const deps = requiredServicesLabel(app.dependencies);
//   const managedUsd = allManagedCostUsd(app.dependencies);
//   const deployHref = `/dashboard/instances/new?imageType=app&app=${encodeURIComponent(app.slug)}`;
// 
//   return (
//     <FrameSection innerClassName="pb-24 pt-16 sm:pt-24">
//       <FadeIn>
//         <Link
//           href="/marketplace"
//           className="mb-8 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-accent"
//         >
//           <ArrowLeft size={14} /> All apps
//         </Link>
//         <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
//           <div className="max-w-2xl">
//             <div className="flex items-start gap-4">
//               <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface">
//                 {/* eslint-disable-next-line @next/next/no-img-element */}
//                 <img
//                   src={app.logo}
//                   alt=""
//                   width={32}
//                   height={32}
//                   className="h-8 w-8 object-contain"
//                 />
//               </span>
//               <div>
//                 <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
//                   {PLATFORM_CATEGORY_LABEL[app.category]}
//                 </p>
//                 <h1 className="mt-1 text-3xl font-medium tracking-tight text-text sm:text-4xl">
//                   {app.name}
//                 </h1>
//                 <p className="mt-3 text-sm leading-relaxed text-text-muted">{app.description}</p>
//               </div>
//             </div>
// 
//             <dl className="mt-10 grid gap-4 sm:grid-cols-2">
//               <div className="rounded-xl border border-border bg-card p-4">
//                 <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
//                   Minimum RAM
//                 </dt>
//                 <dd className="mt-1 text-lg text-text">{ramLabel(app.minRamMb)}</dd>
//               </div>
//               <div className="rounded-xl border border-border bg-card p-4">
//                 <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
//                   Recommended RAM
//                 </dt>
//                 <dd className="mt-1 text-lg text-text">{ramLabel(app.recommendedRamMb)}</dd>
//               </div>
//               <div className="rounded-xl border border-border bg-card p-4">
//                 <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
//                   Disk
//                 </dt>
//                 <dd className="mt-1 text-lg text-text">{app.minDiskGb} GB min</dd>
//               </div>
//               <div className="rounded-xl border border-border bg-card p-4">
//                 <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
//                   App port
//                 </dt>
//                 <dd className="mt-1 text-lg text-text">{app.port}</dd>
//               </div>
//             </dl>
// 
//             {deps ? (
//               <div className="mt-6 rounded-xl border border-border bg-card p-4">
//                 <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted">
//                   Required services
//                 </p>
//                 <p className="mt-1 text-sm text-text">{deps}</p>
//                 {managedUsd > 0 ? (
//                   <p className="mt-2 text-xs text-text-muted">
//                     Optional managed add-ons from ${managedUsd}/mo if we host them for you.
//                   </p>
//                 ) : null}
//                 <ul className="mt-3 space-y-1.5 text-sm text-text-muted">
//                   {(app.dependencies ?? []).map((d) => (
//                     <li key={d.key}>
//                       <span className="text-text">{d.label}</span>
//                       {d.hint ? ` — ${d.hint}` : ""}
//                     </li>
//                   ))}
//                 </ul>
//               </div>
//             ) : null}
//           </div>
// 
//           <div className="w-full shrink-0 rounded-xl border border-border bg-card p-6 lg:w-80">
//             <p className="text-sm text-text-muted">
//               We provision a cluster with {app.name} pre-installed, TLS, and your chosen plan.
//             </p>
//             <Button asChild className="mt-6 w-full">
//               <Link href={deployHref}>
//                 Deploy {app.name} <ArrowRight className="ml-1" />
//               </Link>
//             </Button>
//             <Link
//               href="/pricing"
//               className="mt-3 block text-center text-xs text-text-muted hover:text-accent"
//             >
//               Compare plans
//             </Link>
//           </div>
//         </div>
//       </FadeIn>
//     </FrameSection>
//   );
// }
