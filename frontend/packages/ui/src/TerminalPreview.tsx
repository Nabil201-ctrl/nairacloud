"use client";

import { useState } from "react";
import { Copy, Check } from "@phosphor-icons/react/dist/ssr";

export function TerminalPreview({ lines, showLineNumbers = false }: { lines: string[]; showLineNumbers?: boolean }) {
  const [copied, setCopied] = useState(false);
  const content = lines.join("\n");

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative rounded-md border border-border bg-bg overflow-hidden" style={{ fontFamily: "var(--font-mono)" }}>
      <div className="absolute top-2 right-2 z-10">
        <button
          onClick={handleCopy}
          className="group flex items-center gap-1.5 rounded-sm bg-surface/80 px-2.5 py-1.5 text-[10px] font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label="Copy to clipboard"
        >
          {copied ? (
            <>
              <Check size={12} weight="bold" className="text-success" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy size={12} weight="bold" className="transition-transform group-hover:scale-110" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 text-xs leading-relaxed text-text">
        {showLineNumbers && (
          <>
            {lines.map((_, i) => (
              <span key={i} className="block select-none text-text-muted/50">
                {String(i + 1).padStart(2, " ")}
              </span>
            ))}
          </>
        )}
        <code className={showLineNumbers ? "relative ml-8" : ""}>
          {lines.map((line, i) => (
            <span key={i} className="block">
              {line}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
