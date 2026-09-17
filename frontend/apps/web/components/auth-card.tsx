"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Logo } from "./logo";
import { ShieldCheck } from "@phosphor-icons/react";

interface AuthCardProps {
  title: string;
  sub?: string;
  badge?: string;
  children: ReactNode;
}

export function AuthCard({ title, sub, badge, children }: AuthCardProps) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[420px]"
      >
      {/* Logo */}
      <div className="mb-8 flex justify-center">
        <Logo />
      </div>

      {/* Outer glow ring */}
      <div className="relative group">
        {/* Animated border glow */}
        <div className="absolute -inset-px rounded-2xl bg-gradient-to-b from-accent/30 via-accent/5 to-transparent opacity-60 blur-[1px]" />

        {/* Card body */}
        <div className="relative rounded-2xl border border-white/[0.08] bg-[#0a0f0e]/80 p-1 backdrop-blur-2xl shadow-[0_32px_80px_rgba(0,0,0,0.7)]">
          <div
            className="rounded-[14px] border border-white/[0.06] bg-gradient-to-b from-white/[0.04] to-transparent px-7 py-8 sm:px-8 sm:py-9"
            style={{
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -1px 0 rgba(0,0,0,0.3)",
            }}
          >
            {/* Badge */}
            {badge ? (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/[0.07] px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-[0.15em] text-accent"
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                </span>
                {badge}
              </motion.div>
            ) : null}

            {/* Heading */}
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white sm:text-2xl">
              {title}
            </h1>
            {sub ? (
              <p className="mt-2 text-[13px] leading-relaxed text-white/50">
                {sub}
              </p>
            ) : null}

            {/* Form content */}
            <div className="mt-7">{children}</div>
          </div>
        </div>
      </div>

      {/* Security footer */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="mt-7 flex items-center justify-center gap-1.5 text-[11px] text-white/30"
      >
        <ShieldCheck size={13} weight="fill" className="text-accent/50" />
        <span>256-bit TLS &middot; Paystack secured &middot; SOC 2</span>
      </motion.div>
      </motion.div>
    </div>
  );
}
