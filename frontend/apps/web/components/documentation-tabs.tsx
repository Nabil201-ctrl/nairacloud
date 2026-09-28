"use client";

import { cn } from "@nairacloud/ui";

interface DocTab {
  label: string;
  value: string;
  icon?: React.ReactNode;
}

interface DocumentationTabsProps {
  tabs: DocTab[];
  activeTab: string;
  onChange: (value: string) => void;
  className?: string;
}

export function DocumentationTabs({ tabs, activeTab, onChange, className }: DocumentationTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Documentation sections"
      className={cn("flex items-center gap-1 bg-control rounded-md p-0.5", className)}
    >
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={activeTab === tab.value}
          aria-controls={`panel-${tab.value}`}
          id={`tab-${tab.value}`}
          onClick={() => onChange(tab.value)}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[11px] font-medium transition-all duration-150",
            activeTab === tab.value
              ? "bg-surface text-text shadow-[0_1px_2px_rgba(0,0,0,0.3)]"
              : "text-text-muted hover:text-text hover:bg-control-active"
          )}
        >
          {tab.icon && <span className="shrink-0">{tab.icon}</span>}
          {tab.label}
        </button>
      ))}
    </div>
  );
}

interface DocumentationTabPanelProps {
  value: string;
  activeTab: string;
  children: React.ReactNode;
  className?: string;
}

export function DocumentationTabPanel({ value, activeTab, children, className }: DocumentationTabPanelProps) {
  if (value !== activeTab) return null;

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn("mt-6 animate-in fade-in-0 duration-200", className)}
    >
      {children}
    </div>
  );
}