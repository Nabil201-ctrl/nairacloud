"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@nairacloud/ui";
import { Eye, EyeSlash, CircleNotch } from "@phosphor-icons/react";

export const inputClass =
  "w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-muted/40 transition-all duration-150 focus:border-accent/60 focus:bg-surface focus:outline-none focus:ring-1 focus:ring-accent/20 focus:shadow-[0_0_12px_rgba(0,217,160,0.15)] hover:border-border-hover";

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
      <label className="block text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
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
  placeholder = "••••••••••••",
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
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted/60 transition-colors hover:text-text"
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
        "relative flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-medium text-[#0A0A0B] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed",
        "hover:brightness-105 hover:shadow-[0_0_16px_rgba(0,217,160,0.22)]",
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
