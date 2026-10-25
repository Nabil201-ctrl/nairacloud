import type { ReactNode } from "react";
import { Eyebrow } from "./marketing/primitives";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-3xl px-5 pb-24 pt-16 sm:px-8 md:pt-24">
      <Eyebrow>Legal</Eyebrow>
      <h1 className="mt-5 text-4xl font-semibold tracking-[-0.03em] md:text-5xl">{title}</h1>
      <p className="mt-3 font-mono text-xs text-text-muted">Last updated {updated}</p>
      <div className="mt-10 overflow-x-auto border-t border-border pt-10 [&_a]:text-accent [&_a]:underline [&_code]:rounded [&_code]:bg-white/5 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:tracking-tight [&_h3]:mt-8 [&_h3]:text-base [&_h3]:font-semibold [&_hr]:my-10 [&_hr]:border-border [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_ol]:text-[15px] [&_ol]:text-text-secondary [&_p]:mt-3 [&_p]:text-[15px] [&_p]:leading-relaxed [&_p]:text-text-secondary [&_strong]:text-text [&_table]:mt-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[14px] [&_td]:border-b [&_td]:border-border/60 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_td]:text-text-secondary [&_th]:border-b [&_th]:border-border [&_th]:py-2 [&_th]:pr-4 [&_th]:font-medium [&_th]:text-text [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:text-[15px] [&_ul]:text-text-secondary">
        {children}
      </div>
    </article>
  );
}

/** Renders server-authored policy HTML (from GET /v1/legal/:type) with a graceful fallback. */
export function LegalDocumentBody({ html }: { html?: string | undefined }) {
  if (!html) {
    return (
      <p className="text-[15px] leading-relaxed text-text-secondary">
        This policy is temporarily unavailable. Please try again shortly.
      </p>
    );
  }
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
