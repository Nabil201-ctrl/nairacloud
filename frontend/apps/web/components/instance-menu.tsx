"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DotsThree, Play, Stop, ArrowClockwise, CreditCard, Monitor } from "@phosphor-icons/react";
import { toast } from "sonner";
import { setMockInstanceStatus, type MockInstance } from "@/lib/mock";

export function InstanceMenu({ instance }: { instance: MockInstance }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const act = (label: string) => {
    setOpen(false);
    toast.success(`${label} ${instance.hostname}`);
  };

  const Item = ({ Icon, label, danger, onClick }: { Icon: typeof Play; label: string; danger?: boolean; onClick: () => void }) => (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-surface-hover ${danger ? "text-danger hover:text-danger" : ""}`}
    >
      <Icon size={16} aria-hidden /> {label}
    </button>
  );

  const isPaused = instance.status === "Paused";

  return (
    <div ref={wrapRef} className="relative">
      <button type="button" aria-label={`Actions for ${instance.hostname}`} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="press flex h-8 w-8 items-center justify-center rounded-sm border border-border text-text-muted hover:border-border-hover hover:text-text">
        <DotsThree size={18} aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-30 w-48 rounded-md border border-border bg-surface py-1.5 shadow-2xl">
          {isPaused ? (
            <Item 
              Icon={CreditCard} 
              label="Renew Subscription" 
              onClick={() => { setOpen(false); router.push("/dashboard/billing/wallet"); }} 
            />
          ) : (
            <>
              <Item Icon={Monitor} label="Console" onClick={() => act("Opening console for")} />
              {instance.status !== "Running" ? (
                <Item Icon={Play} label="Start" onClick={() => { setOpen(false); setMockInstanceStatus(instance.id, "Running"); toast.success(`${instance.hostname} started`); }} />
              ) : (
                <Item Icon={Stop} label="Stop" onClick={() => { setOpen(false); setMockInstanceStatus(instance.id, "Stopped"); toast.success(`${instance.hostname} stopped`); }} />
              )}
              <Item Icon={ArrowClockwise} label="Rebuild OS" onClick={() => act("Rebuilding")} />
            </>
          )}
        </div>
      )}
    </div>
  );
}