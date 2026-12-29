import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupees(paise: number, opts: { withSymbol?: boolean } = {}) {
  const { withSymbol = true } = opts;
  const rupees = paise / 100;
  const s = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
  return withSymbol ? `₹${s}` : s;
}

export function formatTimeIST(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
    hour12: false,
  }).format(date);
}

export function formatDateIST(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in India, `daysAgo` days back. Servers run on UTC, so setHours(0) is 5:30 AM here. */
export function startOfDayIST(daysAgo = 0, now = new Date()) {
  const day = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) - daysAgo;
  return new Date(day * DAY_MS - IST_OFFSET_MS);
}

export function elapsedSeconds(from: Date | string) {
  const t = typeof from === "string" ? new Date(from).getTime() : from.getTime();
  return Math.floor((Date.now() - t) / 1000);
}

export function fmtElapsed(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function randomOtp(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000);
}

export function tenantHeaders(tenantId: string | null) {
  if (!tenantId) return {} as Record<string, string>;
  return { "x-tenant-id": tenantId };
}

/** Build a canteen-scoped URL path: /c/{slug}{path} */
export function canteenPath(slug: string, path: string): string {
  return `/c/${slug}${path}`;
}

/** Build a login redirect URL with next param */
export function loginRedirect(slug: string, next: string): string {
  return `/c/${slug}/login?next=${encodeURIComponent(next)}`;
}
