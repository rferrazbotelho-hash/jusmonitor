import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateBr(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBr(isoDateTime: string): string {
  const datePart = formatDateBr(isoDateTime.slice(0, 10));
  const timeMatch = /T(\d{2}:\d{2})/.exec(isoDateTime);
  return timeMatch ? `${datePart} às ${timeMatch[1]}` : datePart;
}
