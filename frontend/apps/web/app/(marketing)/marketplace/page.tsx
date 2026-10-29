// import type { Metadata } from "next";
// import Link from "next/link";
// import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
// import { Button } from "@nairacloud/ui";
// import { FadeIn, Stagger, StaggerItem } from "@/components/marketing/motion";
// import { FrameSection, SectionHeading } from "@/components/marketing/primitives";
// import { HeroBackground } from "@/components/hero-background";
// import {
//   PLATFORMS,
//   PLATFORM_CATEGORY_LABEL,
//   type PlatformCategory,
//   ramLabel,
//   requiredServicesLabel,
// } from "@/lib/catalog";
// 
// export const metadata: Metadata = {
//   title: "Marketplace",
//   description: "One-click open-source apps on NairaCloud — Chatwoot, n8n, WordPress, Rakazo and more.",
//   alternates: { canonical: "/marketplace" },
// };
// 
// const CATEGORIES: Array<{ key: "all" | PlatformCategory; label: string }> = [
//   { key: "all", label: "All" },
//   { key: "support", label: "Support" },
//   { key: "dev-tool", label: "Dev tools" },
//   { key: "ai", label: "AI" },
//   { key: "website", label: "Websites" },
// ];
// 
// export default function MarketplacePage({
//   searchParams,
// }: {
//   searchParams?: { category?: string };
// }) {
//   const cat = (searchParams?.category ?? "all") as "all" | PlatformCategory;
//   const apps =
//     cat === "all" ? PLATFORMS : PLATFORMS.filter((p) => p.category === cat);
// 
//   return (
//     <>
//       <FrameSection innerClassName="relative isolate overflow-hidden pb-12 pt-16 sm:pt-24">
//         <HeroBackground />
//         <FadeIn>
//           <SectionHeading
//             as="h1"
//             align="center"
//             title="App marketplace"
//             description={`${PLATFORMS.length} open-source platforms, installed for you with SSL. Pick an app, choose a plan, deploy.`}
//           />
//         </FadeIn>
//         <FadeIn delay={0.05} className="mt-10 flex flex-wrap justify-center gap-2">
//           {CATEGORIES.map((c) => {
//             const active = c.key === cat;
//             const href =
//               c.key === "all" ? "/marketplace" : `/marketplace?category=${c.key}`;
//             return (
//               <Link
//                 key={c.key}
//                 href={href}
//                 className={`rounded-full border px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
//                   active
//                     ? "border-accent bg-accent/10 text-accent"
//                     : "border-border-subtle text-text-muted hover:border-border hover:text-text"
//                 }`}
//               >
//                 {c.label}
//               </Link>
//             );
//           })}
//         </FadeIn>
//       </FrameSection>
// 
//       <FrameSection innerClassName="pb-24 pt-4">
//         <Stagger className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
//           {apps.map((p) => {
//             const deps = requiredServicesLabel(p.dependencies);
//             return (
//               <StaggerItem key={p.slug} className="flex">
//                 <Link
//                   href={`/marketplace/${p.slug}`}
//                   className="group flex w-full flex-col bg-card p-6 transition-colors hover:bg-main"
//                 >
//                   <div className="flex items-center gap-3">
//                     <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface">
//                       {/* eslint-disable-next-line @next/next/no-img-element */}
//                       <img
//                         src={p.logo}
//                         alt=""
//                         width={22}
//                         height={22}
//                         className="h-[22px] w-[22px] object-contain"
//                         loading="lazy"
//                       />
//                     </span>
//                     <h2 className="text-[15px] font-medium text-text group-hover:text-accent">
//                       {p.name}
//                     </h2>
//                   </div>
//                   <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">
//                     {PLATFORM_CATEGORY_LABEL[p.category]}
//                   </p>
//                   <p className="mt-2 flex-1 text-[13px] leading-relaxed text-text-muted line-clamp-3">
//                     {p.description}
//                   </p>
//                   <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-text-muted">
//                     <span>{ramLabel(p.minRamMb)} RAM min</span>
//                     {deps ? <span className="truncate">{deps}</span> : null}
//                   </div>
//                   <span className="mt-4 inline-flex items-center gap-1 text-[13px] text-accent">
//                     View details <ArrowRight size={14} />
//                   </span>
//                 </Link>
//               </StaggerItem>
//             );
//           })}
//         </Stagger>
//         {apps.length === 0 ? (
//           <p className="mt-8 text-center text-sm text-text-muted">No apps in this category yet.</p>
//         ) : null}
//         <FadeIn className="mt-14 flex justify-center">
//           <Button asChild>
//             <Link href="/dashboard/instances/new?imageType=app">
//               Deploy a cluster <ArrowRight className="ml-1" />
//             </Link>
//           </Button>
//         </FadeIn>
//       </FrameSection>
//     </>
//   );
// }
