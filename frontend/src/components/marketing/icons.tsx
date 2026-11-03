import type { ReactElement } from "react"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  AlertCircleIcon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  BankIcon,
  BrowserIcon,
  CancelCircleIcon,
  ChartLineIcon,
  CheckIcon,
  CheckmarkCircle01Icon,
  ComputerTerminal01Icon,
  Copy01Icon,
  CreditCardIcon,
  CubeIcon,
  CustomerService01Icon,
  DollarSignIcon,
  File02Icon,
  FingerPrintIcon,
  FlashIcon,
  GridViewIcon,
  HardDriveIcon,
  FileStackIcon,
} from "@hugeicons/core-free-icons"

type LegacyIconProps = {
  className?: string
  size?: number
  weight?: "regular" | "duotone" | "fill" | "bold"
  "aria-hidden"?: boolean
}

export type LegacyIcon = (props: LegacyIconProps) => ReactElement

function make(icon: IconSvgElement): LegacyIcon {
  return function LegacyIconComponent({
    className,
    size = 16,
    weight,
  }: LegacyIconProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={weight === "bold" ? 2 : 1.5}
        className={className}
        aria-hidden
      />
    )
  }
}

export const ArrowRight = make(ArrowRight02Icon)
export const Browser = make(BrowserIcon)
export const CaretRight = make(ArrowRight01Icon)
export const ChartLineUp = make(ChartLineIcon)
export const CheckCircle = make(CheckmarkCircle01Icon)
export const CreditCard = make(CreditCardIcon)
export const CurrencyDollar = make(DollarSignIcon)
export const Key = make(FingerPrintIcon)
export const Lifebuoy = make(CustomerService01Icon)
export const Receipt = make(File02Icon)
export const RocketLaunch = make(FlashIcon)
export const TerminalWindow = make(ComputerTerminal01Icon)
export const ArrowClockwise = make(ArrowReloadHorizontalIcon)
export const ChartLine = make(ChartLineIcon)
export const Cube = make(CubeIcon)
export const HardDrives = make(HardDriveIcon)
export const SquaresFour = make(GridViewIcon)
export const Bank = make(BankIcon)
export const WarningCircle = make(AlertCircleIcon)
export const Check = make(CheckIcon)
export const Copy = make(Copy01Icon)
export const Stack = make(FileStackIcon)
export const XCircle = make(CancelCircleIcon)
export const CircleNotch = make(ArrowReloadHorizontalIcon)
