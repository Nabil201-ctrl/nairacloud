"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@nairacloud/ui";
import { Eye, EyeSlash, CircleNotch } from "@phosphor-icons/react";

export const inputClass =
  "w-full rounded-lg border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-[13px] text-white placeholder:text-white/30 transition-all duration-200 focus:border-accent/50 focus:bg-white/[0.06] focus:outline-none focus:ring-1 focus:ring-accent/20 focus:shadow-[0_0_12px_rgba(0,217,160,0.08)] hover:border-white/[0.12] hover:bg-white/[0.05]";

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/40">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[11px] text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordInput({
  value,
  onChange,
  autoComplete = "current-password",
  placeholder = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022",
  required = true,
  className,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        className={cn(inputClass, "pr-10", className)}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 transition-colors hover:text-white/60"
      >
        {show ? <EyeSlash size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export function Submit({
  pending,
  disabled = false,
  children,
  className,
}: {
  pending: boolean;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn(
        "press relative flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-[13px] font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed",
        "bg-accent text-[#050a09] shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.15)]",
        "hover:bg-[#00c896] hover:shadow-[0_2px_12px_rgba(0,217,160,0.25)]",
        "active:scale-[0.98]",
        className,
      )}
    >
      {pending ? (
        <>
          <CircleNotch size={15} className="animate-spin" />
          <span>Processing...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
