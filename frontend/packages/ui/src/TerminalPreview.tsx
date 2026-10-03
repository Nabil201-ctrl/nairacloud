"use client";

import { useState } from "react";
import { Copy, Check } from "@phosphor-icons/react/dist/ssr";

function highlightLine(line: string): React.ReactNode {
  // Match prompt like "root@server:~# " or "$ "
  const promptMatch = line.match(/^(\s*)((?:root@[\w\-\.]+:[\w\-\~]+[#$]|[$#])\s?)(.*)$/);
  if (promptMatch) {
    const indent = promptMatch[1] ?? "";
    const prompt = promptMatch[2] ?? "";
    const rest = promptMatch[3] ?? "";
    return (
      <>
        <span className="text-text-muted">{indent}</span>
        <span className="text-accent">{prompt}</span>
        {highlightCommand(rest)}
      </>
    );
  }

  // Match comment lines
  if (line.trim().startsWith("#")) {
    return <span className="text-text-muted/70 italic">{line}</span>;
  }

  // Default output line
  return highlightOutput(line);
}

function highlightCommand(text: string): React.ReactNode {
  // Simple tokenization for common shell patterns
  const tokens = text.split(/(\s+|&&|\|\||;|<|>|\||`|\$\(|\$\{|\$\w+|\$\d+)/).filter(Boolean);

  return tokens.map((token, i) => {
    if (/^\s+$/.test(token)) return <span key={i}>{token}</span>;
    if (/^(&&|\|\||;)$/.test(token)) return <span key={i} className="text-accent">{token}</span>;
    if (/^[<>|]$/.test(token)) return <span key={i} className="text-accent">{token}</span>;
    if (/^`|^\$\(|^\$\{/.test(token)) return <span key={i} className="text-yellow-400">{token}</span>;
    if (/^\$\w+|^\$\d+/.test(token)) return <span key={i} className="text-yellow-400">{token}</span>;
    if (/^\-{1,2}[\w-]+/.test(token)) return <span key={i} className="text-cyan-400">{token}</span>;
    if (/^[~\/].*\.[\w]+|^[~\/][\w\-\/\.]*/.test(token) && !/^\s/.test(token)) return <span key={i} className="text-green-400">{token}</span>;
    if (/^[\w-]+=/.test(token)) return <span key={i} className="text-orange-400">{token}</span>;
    if (/^\d+$/.test(token)) return <span key={i} className="text-purple-400">{token}</span>;
    return <span key={i} className="text-text">{token}</span>;
  });
}

function highlightOutput(text: string): React.ReactNode {
  // Highlight common output patterns
  const tokens = text
    .split(
      /(\s+|https?:\/\/[^\s]+|[\w.-]+@[\w.-]+\.\w+|\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|\b\d+\.\d+\.\d+\b|error|Error|ERROR|warning|Warning|WARN|success|Success|OK|FAIL|fail|Fail)/gi,
    )
    .filter(Boolean);

  return tokens.map((token, i) => {
    if (/^\s+$/.test(token)) return <span key={i}>{token}</span>;
    if (/https?:\/\/[^\s]+/.test(token)) return <span key={i} className="text-blue-400 underline">{token}</span>;
    if (/[\w.-]+@[\w.-]+\.\w+/.test(token)) return <span key={i} className="text-cyan-400">{token}</span>;
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(token)) return <span key={i} className="text-green-400">{token}</span>;
    if (/^\d+\.\d+\.\d+$/.test(token)) return <span key={i} className="text-purple-400">{token}</span>;
    if (/^(error|Error|ERROR|FAIL|fail|Fail)$/i.test(token)) return <span key={i} className="text-red-400 font-medium">{token}</span>;
    if (/^(warning|Warning|WARN)$/i.test(token)) return <span key={i} className="text-yellow-400 font-medium">{token}</span>;
    if (/^(success|Success|OK)$/i.test(token)) return <span key={i} className="text-green-400 font-medium">{token}</span>;
    return <span key={i} className="text-text-secondary">{token}</span>;
  });
}

export function TerminalPreview({ lines, showLineNumbers = false }: { lines: string[]; showLineNumbers?: boolean }) {
  const [copied, setCopied] = useState(false);
  const content = lines.join("\n");

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative overflow-hidden rounded-md border border-border bg-bg" style={{ fontFamily: "var(--font-mono)" }}>
      <div className="absolute right-2 top-2 z-10">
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
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-text">
        <code className="block min-w-0">
          {lines.map((line, i) => (
            <span key={i} className="flex gap-3">
              {showLineNumbers && (
                <span className="w-5 shrink-0 select-none text-right tabular-nums text-text-muted/50">
                  {i + 1}
                </span>
              )}
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-all">
                {highlightLine(line) || "\u00A0"}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
