"use client";

import Link from "next/link";
import { ArrowRight, GithubLogo, DiscordLogo, TwitterLogo } from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";

export function SidebarBottomCTA() {
  return (
    <div className="border-t border-border pt-4 space-y-4">
      <Link
        href="/docs/getting-started"
        className={cn(
          "flex items-center justify-center gap-2 px-4 py-2.5 rounded-md",
          "bg-accent text-accent-fg font-semibold text-[12px]",
          "hover:bg-accent-hover transition-colors"
        )}
      >
        Get Started
        <ArrowRight size={12} weight="bold" />
      </Link>

      <div className="flex items-center justify-center gap-3">
        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-nav-hover transition-colors"
          aria-label="GitHub"
        >
          <GithubLogo size={16} weight="duotone" />
        </a>
        <a
          href="https://discord.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-nav-hover transition-colors"
          aria-label="Discord"
        >
          <DiscordLogo size={16} weight="duotone" />
        </a>
        <a
          href="https://twitter.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:text-text hover:bg-nav-hover transition-colors"
          aria-label="Twitter"
        >
          <TwitterLogo size={16} weight="duotone" />
        </a>
      </div>

      <p className="text-center text-[10px] text-text-muted">
        Built with care by the NairaCloud team
      </p>
    </div>
  );
}