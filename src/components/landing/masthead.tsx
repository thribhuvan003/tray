"use client";

import { useRef, useState } from "react";
import Link from "next/link";

const anchors = [
  { href: "#walkthrough", label: "How it works" },
  { href: "#demos", label: "Try the demos" },
  { href: "#trust", label: "Questions" },
];

export function Masthead() {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  return (
    <header
      className="lp-masthead"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          close();
          menuButton.current?.focus();
        }
      }}
    >
      <div className="lp-wrap lp-masthead-row">
        <a href="#top" className="lp-brand" aria-label="Tray, back to top" onClick={close}>
          Tray
        </a>
        <nav className="lp-nav" aria-label="Main">
          {anchors.map(({ href, label }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <Link href="/login" className="lp-signin">
          Sign in
        </Link>
        <Link href="/get-started" className="lp-masthead-setup">
          Set up my stall
        </Link>
        <button
          ref={menuButton}
          className="lp-menu-btn"
          type="button"
          aria-expanded={open}
          aria-controls="lp-mobile-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <nav id="lp-mobile-menu" className="lp-mobile-menu" aria-label="Mobile" hidden={!open}>
        {anchors.map(({ href, label }) => (
          <a key={href} href={href} onClick={close}>
            {label}
          </a>
        ))}
        <Link href="/get-started" onClick={close}>
          Set up my stall
        </Link>
      </nav>
    </header>
  );
}
