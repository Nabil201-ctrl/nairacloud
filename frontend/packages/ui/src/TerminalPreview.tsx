export function TerminalPreview({ lines }: { lines: string[] }) {
  return (
    <pre className="overflow-x-auto rounded-md border border-border bg-bg p-4 text-xs leading-relaxed text-text" style={{ fontFamily: "var(--font-mono)" }}>
      {lines.join("\n")}
    </pre>
  );
}
