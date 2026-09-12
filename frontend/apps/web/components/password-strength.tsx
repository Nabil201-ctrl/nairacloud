"use client";

import { passwordScore } from "@/lib/validation";
import { Check, X } from "@phosphor-icons/react";

const LABELS = ["Too weak", "Weak", "Fair", "Good", "Strong"];
const COLORS = [
  "bg-red-500",
  "bg-orange-500",
  "bg-amber-400",
  "bg-emerald-400",
  "bg-accent",
];

export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;
  const score = passwordScore(value);
  const hasLength = value.length >= 8;
  const hasLetter = /[A-Za-z]/.test(value);
  const hasNumber = /\d/.test(value);

  return (
    <div aria-live="polite" className="space-y-2.5">
      {/* Strength bars */}
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[3px] flex-1 rounded-full bg-white/[0.06] overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                i < score ? COLORS[score] : ""
              }`}
              style={{ width: i < score ? "100%" : "0%" }}
            />
          </div>
        ))}
      </div>

      {/* Label */}
      <div className="flex items-center justify-between">
        <div className="flex gap-3">
          {[
            { ok: hasLength, label: "8+" },
            { ok: hasLetter, label: "Aa" },
            { ok: hasNumber, label: "123" },
          ].map((r) => (
            <span
              key={r.label}
              className={`flex items-center gap-0.5 text-[10px] font-mono transition-colors ${
                r.ok ? "text-accent" : "text-white/20"
              }`}
            >
              {r.ok ? <Check size={10} weight="bold" /> : <X size={10} />}
              {r.label}
            </span>
          ))}
        </div>
        <span
          className={`text-[10px] font-semibold uppercase tracking-widest ${
            score >= 3 ? "text-accent" : "text-white/30"
          }`}
        >
          {LABELS[score]}
        </span>
      </div>
    </div>
  );
}
