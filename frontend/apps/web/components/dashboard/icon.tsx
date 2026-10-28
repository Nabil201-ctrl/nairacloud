"use client";

import {
  ArrowRight,
  ComputerTower,
  HardDrive,
  Plus,
  TerminalWindow,
  TrendUp,
  Wallet,
} from "@phosphor-icons/react";

type IconName =
  | "computerTower"
  | "trendUp"
  | "wallet"
  | "hardDrive"
  | "terminalWindow"
  | "arrowRight"
  | "plus";

const ICONS: Record<IconName, React.ComponentType<any>> = {
  computerTower: ComputerTower,
  trendUp: TrendUp,
  wallet: Wallet,
  hardDrive: HardDrive,
  terminalWindow: TerminalWindow,
  arrowRight: ArrowRight,
  plus: Plus,
};

export function Icon({
  name,
  size,
  weight,
  className,
}: {
  name: IconName;
  size?: number;
  weight?: "regular" | "bold" | "fill" | "duotone" | "light";
  className?: string;
}) {
  const Icon = ICONS[name];
  return <Icon size={size} weight={weight} className={className} />;
}
