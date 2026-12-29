"use client";

import React from "react";
import Link from "next/link";
import { trayFontVars } from "@/components/landing/fonts";
import type { TicketStatus } from "@/app/demo/_lib/data";
import "@/components/landing/theme.css";
import "./demo.css";

type Screen = "customer" | "kitchen" | "owner";

const SCREENS: { id: Screen; label: string; href: string }[] = [
  { id: "customer", label: "Customer", href: "/demo/student" },
  { id: "kitchen", label: "Kitchen", href: "/demo/kitchen" },
  { id: "owner", label: "Owner", href: "/demo/admin" },
];

/** Shared frame for the three demos: theme, fonts and the strip that links them. */
export function DemoShell({
  current,
  className,
  children,
}: {
  current: Screen;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`tray-theme demo ${trayFontVars} ${className}`}>
      <nav className="demo-nav" aria-label="Demo screens">
        <Link href="/" className="demo-nav-back">
          Back to Tray
        </Link>
        <ul className="demo-nav-screens">
          {SCREENS.map((s) => (
            <li key={s.id}>
              <Link href={s.href} aria-current={s.id === current ? "page" : undefined}>
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
        <p className="demo-nav-note">Sample data, nothing is charged</p>
      </nav>
      {children}
    </div>
  );
}

/** The only words the demos use for where an order is. */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  incoming: "New",
  preparing: "Cooking",
  ready: "Ready",
  collected: "Collected",
};

export function StatusTag({ status }: { status: TicketStatus }) {
  return (
    <span className="demo-status" data-status={status}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Green dot for veg, brown triangle for non-veg, as printed on Indian food packs. */
export function DietMark({ nonVeg }: { nonVeg: boolean }) {
  return (
    <svg
      className="demo-diet"
      data-nonveg={nonVeg}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      role="img"
      aria-label={nonVeg ? "Non-veg" : "Veg"}
    >
      <rect x="1" y="1" width="14" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {nonVeg ? <path d="M8 4.2 12 11.4H4Z" fill="currentColor" /> : <circle cx="8" cy="8" r="3.4" fill="currentColor" />}
    </svg>
  );
}

/** Modal on the native dialog element, which handles focus and Escape. */
export function DemoDialog({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="demo-dialog"
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="demo-dialog-body">{children}</div>
    </dialog>
  );
}
