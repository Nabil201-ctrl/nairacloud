"use client";

import { cn } from "@nairacloud/ui";
import { Check } from "@phosphor-icons/react/dist/ssr";

interface StepperStep {
  number: number;
  title: string;
  description: string;
  content?: React.ReactNode;
  completed?: boolean;
  active?: boolean;
}

interface VerticalStepperProps {
  steps: StepperStep[];
  className?: string;
  connectorClassName?: string;
}

export function VerticalStepper({ steps, className, connectorClassName }: VerticalStepperProps) {
  return (
    <ol className={cn("relative space-y-10", className)}>
      <div
        className={cn(
          "absolute left-6 top-0 bottom-0 w-px",
          connectorClassName || "bg-border"
        )}
        aria-hidden="true"
      />
      {steps.map((step, index) => (
        <li key={step.number} className="relative">
          <div className="flex gap-4">
            <div
              className={cn(
                "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold transition-all",
                step.completed
                  ? "bg-accent border-accent text-accent-fg"
                  : step.active
                  ? "bg-surface border-accent text-accent"
                  : "bg-surface border-border text-text-muted"
              )}
              aria-current={step.active ? "step" : undefined}
            >
              {step.completed ? <Check size={16} weight="bold" /> : step.number}
            </div>
            <div className="pt-1 flex-1 min-w-0">
              <h3 className={cn(
                "font-semibold text-text",
                step.active && "text-accent"
              )}>
                {step.title}
              </h3>
              <p className="mt-1 text-sm text-text-muted">{step.description}</p>
              {step.content && (
                <div className="mt-3">{step.content}</div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

interface StepperStepProps extends StepperStep {}

export function StepperStep({ number, title, description, content, completed, active }: StepperStepProps) {
  return (
    <li className="relative">
      <div className="flex gap-4">
        <div
          className={cn(
            "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold transition-all",
            completed
              ? "bg-accent border-accent text-accent-fg"
              : active
              ? "bg-surface border-accent text-accent"
              : "bg-surface border-border text-text-muted"
          )}
          aria-current={active ? "step" : undefined}
        >
          {completed ? <Check size={16} weight="bold" /> : number}
        </div>
        <div className="pt-1 flex-1 min-w-0">
          <h3 className={cn(
            "font-semibold text-text",
            active && "text-accent"
          )}>
            {title}
          </h3>
          <p className="mt-1 text-sm text-text-muted">{description}</p>
          {content && <div className="mt-3">{content}</div>}
        </div>
      </div>
    </li>
  );
}