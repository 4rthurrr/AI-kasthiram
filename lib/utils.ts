import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number, decimals = 2): string {
  if (Number.isInteger(value)) return value.toString();
  return Number(value.toFixed(decimals)).toString();
}

export function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(2)}%`;
}

export function formatBaseQuantity(
  units: number,
  packageQuantity: number,
  baseUnit: string,
  distributionUnit: string
): string {
  const baseTotal = units * packageQuantity;
  if (packageQuantity === 1 && baseUnit.toLowerCase() === distributionUnit.toLowerCase()) {
    return `${units} ${distributionUnit}${units === 1 ? "" : "s"}`;
  }
  return `${formatNumber(baseTotal)} ${baseUnit} (${units} × ${distributionUnit})`;
}
