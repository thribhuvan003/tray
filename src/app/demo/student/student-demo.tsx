"use client";

import React from "react";
import Link from "next/link";
import { Check, Minus, Plus, X } from "lucide-react";
import {
  DEFAULT_ID,
  getCanteen,
  listCanteens,
  type Canteen,
  type TicketDiet,
  type TicketStatus,
} from "@/app/demo/_lib/data";
import {
  INBOX_KEY,
  STORAGE_CANTEEN,
  fmtClock,
  getSelectedCanteenId,
  getSpecials,
  hasStoredSpecials,
  pushInbox,
  readInbox,
  setSelectedCanteenId,
  specialsKey,
  subscribeStorage,
} from "@/app/demo/_lib/store";
import { DemoDialog, DemoShell, DietMark, STATUS_LABEL } from "@/app/demo/_lib/demo-shell";
import "./student.css";

/** Seconds after payment at which the tracker moves on when nobody works the kitchen demo. */
const TRACK_STEPS: { status: TicketStatus; at: number; headline: string; text: string }[] = [
  { status: "incoming", at: 0, headline: "Paid. The kitchen has your order", text: "Your order is on the kitchen board." },
  { status: "preparing", at: 14, headline: "Your food is cooking", text: "The kitchen has started your order." },
  { status: "ready", at: 38, headline: "Ready. Show your code at the counter", text: "Collect it with your four-digit code." },
  { status: "collected", at: Infinity, headline: "Collected. Enjoy your meal", text: "The stall checked your code and handed it over." },
];

interface BoardItem {
  id: string;
  name: string;
  desc: string;
  price: number;
  cat: string;
  diet: "veg" | "nv";
  isSpecial: boolean;
}

interface DemoOrder {
  id: string;
  num: number;
  otp: string;
  lines: { name: string; qty: number; price: number; diet: TicketDiet }[];
  total: number;
  placedAt: number;
}

function allBoardItems(c: Canteen, includeStoredSpecials: boolean): BoardItem[] {
  const specials =
    includeStoredSpecials && hasStoredSpecials(c.id) ? getSpecials(c.id) : (c.defaultSpecials ?? []);
  const specialItems: BoardItem[] = specials.map((s) => ({
    id: `special-${s.id}`,
    name: s.name,
    desc: s.desc,
    price: s.price,
    cat: "all",
    diet: s.diet === "nonveg" ? "nv" : "veg",
    isSpecial: true,
  }));
  return specialItems.concat(c.menu.map((m) => ({ ...m, isSpecial: false })));
}

export function StudentDemo() {
  const [ready, setReady] = React.useState(false);
  const [canteenId, setCanteenId] = React.useState(DEFAULT_ID);
  const [cart, setCart] = React.useState<Record<string, number>>({});
  const [activeCat, setActiveCat] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [payOpen, setPayOpen] = React.useState(false);
  const [order, setOrder] = React.useState<DemoOrder | null>(null);
  const [nowTs, setNowTs] = React.useState(() => Date.now());
  const [, forceRender] = React.useReducer((x: number) => x + 1, 0);

  React.useEffect(() => {
    setCanteenId(getSelectedCanteenId());
    setReady(true);
    const unsub = subscribeStorage([STORAGE_CANTEEN, INBOX_KEY, "tray_specials_"], () => {
      setCanteenId(getSelectedCanteenId());
      forceRender();
    });
    return unsub;
  }, []);

  const headlineRef = React.useRef<HTMLHeadingElement>(null);
  const orderId = order?.id;
  React.useEffect(() => {
    if (orderId) headlineRef.current?.focus();
  }, [orderId]);

  const hasOrder = !!order;
  React.useEffect(() => {
    if (!hasOrder) return;
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasOrder]);

  const c = getCanteen(canteenId);
  // Render the default menu in the server response so first paint has the same
  // geometry as the hydrated app. Browser-stored specials are merged after mount.
  const all = allBoardItems(c, ready);

  const q = search.trim().toLowerCase();
  const visible = all.filter((m) => {
    const catOk = activeCat === "all" || m.cat === activeCat;
    const qOk = !q || m.name.toLowerCase().includes(q) || (m.desc || "").toLowerCase().includes(q);
    return catOk && qOk;
  });

  const cartLines = Object.keys(cart)
    .map((id) => {
      const item = all.find((m) => m.id === id);
      if (!item) return null;
      return { id, name: item.name, qty: cart[id], lineTotal: cart[id] * item.price };
    })
    .filter(Boolean) as { id: string; name: string; qty: number; lineTotal: number }[];
  const cartTotal = cartLines.reduce((a, l) => a + l.lineTotal, 0);
  const cartCount = cartLines.reduce((a, l) => a + l.qty, 0);

  const inc = (id: string) => setCart((s) => ({ ...s, [id]: (s[id] || 0) + 1 }));
  const dec = (id: string) =>
    setCart((s) => {
      const next = { ...s };
      if ((next[id] || 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  const removeLine = (id: string) =>
    setCart((s) => {
      const next = { ...s };
      delete next[id];
      return next;
    });

  const confirmPay = () => {
    const lines = Object.keys(cart)
      .map((id) => {
        const item = all.find((m) => m.id === id);
        return item
          ? { name: item.name, qty: cart[id], price: item.price, diet: (item.diet === "nv" ? "nonveg" : "veg") as TicketDiet }
          : null;
      })
      .filter(Boolean) as DemoOrder["lines"];
    if (!lines.length) return;
    const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
    const prefix = c.kitchenTickets[0] ? c.kitchenTickets[0].id.split("-")[0] : "T";
    let num = (c.counterBase || 2400) + 6 + Math.floor(Math.random() * 40);
    // Orders are looked up by number, so never reuse one that is still stored.
    const taken = new Set(readInbox().map((t) => t.id));
    while (taken.has(`${prefix}-${num}`)) num += 1;
    const newOrder: DemoOrder = {
      id: `${prefix}-${num}`,
      num,
      otp: String(1000 + Math.floor(Math.random() * 9000)),
      lines,
      total,
      placedAt: Date.now(),
    };
    pushInbox({
      id: newOrder.id,
      student: "You (demo)",
      status: "incoming",
      placedAt: newOrder.placedAt,
      total,
      otp: newOrder.otp,
      canteenId: c.id,
      items: lines.map((l) => ({ name: l.name, diet: l.diet, tgt: 6, q: l.qty })),
    });
    setOrder(newOrder);
    setPayOpen(false);
    setCart({});
  };

  // The tracker follows the kitchen demo, and otherwise moves on by itself.
  const elapsed = order ? (nowTs - order.placedAt) / 1000 : 0;
  const kitchenStatus = order ? readInbox().find((t) => t.id === order.id)?.status : undefined;
  const timerPhase = TRACK_STEPS.filter((s) => elapsed >= s.at).length - 1;
  const phase = Math.max(0, timerPhase, TRACK_STEPS.findIndex((s) => s.status === kitchenStatus));

  const specials = visible.filter((m) => m.isSpecial);
  const regular = visible.filter((m) => !m.isSpecial);

  const renderItem = (m: BoardItem) => {
    const qty = cart[m.id] || 0;
    return (
      <li key={m.id} className="sd-item">
        <DietMark nonVeg={m.diet === "nv"} />
        <div className="sd-item-text">
          <h3>{m.name}</h3>
          <p>{m.desc}</p>
        </div>
        <span className="sd-price">₹{m.price}</span>
        <div className="sd-step">
          {qty > 0 ? (
            <>
              <button type="button" className="sd-qty-btn" aria-label={`Remove one ${m.name}`} onClick={(e) => {
                // This button goes with the last one, so hand focus to Add.
                if (qty === 1) e.currentTarget.parentElement?.querySelector<HTMLElement>("button:last-of-type")?.focus();
                dec(m.id);
              }}>
                <Minus size={18} aria-hidden />
              </button>
              <span className="sd-qty">{qty}</span>
            </>
          ) : null}
          {/* One button in both states, so keyboard focus survives the first tap. */}
          <button
            key="add"
            type="button"
            className={qty > 0 ? "sd-qty-btn" : "sd-add-btn"}
            aria-label={qty > 0 ? `Add one more ${m.name}` : `Add ${m.name}`}
            disabled={!ready} // a tap before hydration would be lost
            onClick={() => inc(m.id)}
          >
            {qty > 0 ? <Plus size={18} aria-hidden /> : "Add"}
          </button>
        </div>
      </li>
    );
  };

  return (
    <DemoShell current="customer" className="sd">
      <header className="sd-head">
        <div className="sd-head-in">
          {order ? (
            <p className="demo-stall">{c.name}</p>
          ) : (
            <h1 className="demo-stall">{c.name}</h1>
          )}
          <p>{c.block}</p>
          <p>{c.openLabel}</p>
        </div>
      </header>

      {!order && (
        <main className="sd-menu">
          <section className="sd-stalls" aria-label="Sample stalls">
            <div className="demo-stalls">
              {listCanteens().map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="demo-stall-btn"
                  aria-pressed={x.id === c.id}
                  onClick={() => {
                    setSelectedCanteenId(x.id);
                    setCanteenId(x.id);
                    setCart({});
                    setActiveCat("all");
                    setSearch("");
                    setOrder(null);
                  }}
                >
                  {x.name}
                </button>
              ))}
            </div>
          </section>

          <section className="sd-list" aria-label="Menu">
            <label className="demo-field">
              Search the menu
              <input
                type="search"
                className="demo-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Try "${c.menu[0]?.name ?? "meals"}"`}
              />
            </label>
            <div className="sd-cats" role="group" aria-label="Filter the menu">
              {c.categories.map((cat) => (
                <button key={cat.id} type="button" aria-pressed={cat.id === activeCat} onClick={() => setActiveCat(cat.id)}>
                  {cat.label}
                </button>
              ))}
            </div>

            {specials.length > 0 && (
              <>
                <h2>Today&apos;s specials</h2>
                <ul>{specials.map(renderItem)}</ul>
              </>
            )}
            {regular.length > 0 && (
              <>
                <h2>{c.categories.find((cat) => cat.id === activeCat && cat.id !== "all")?.label ?? "Menu"}</h2>
                <ul>{regular.map(renderItem)}</ul>
              </>
            )}
            {visible.length === 0 && (
              <div className="demo-empty">
                <b>Nothing on this menu matches</b>
                <p>Check the spelling, or go back to the full menu.</p>
                <button
                  type="button"
                  className="demo-btn"
                  onClick={() => {
                    setSearch("");
                    setActiveCat("all");
                  }}
                >
                  Show the full menu
                </button>
              </div>
            )}

            {cartCount > 0 && (
              <a href="#your-order" className="sd-jump">
                <span>
                  {cartCount} item{cartCount === 1 ? "" : "s"}, ₹{cartTotal}
                </span>
                <span>View order</span>
              </a>
            )}
          </section>

          <aside className="sd-order" id="your-order" aria-labelledby="your-order-title">
            <h2 id="your-order-title">Your order</h2>
            {cartCount > 0 ? (
              <>
                <ul>
                  {cartLines.map((line) => (
                    <li key={line.id} className="sd-line">
                      <span>
                        {line.name} × {line.qty}
                      </span>
                      <span className="demo-num">₹{line.lineTotal}</span>
                      <button
                        type="button"
                        className="sd-remove-btn"
                        aria-label={`Remove ${line.name}`}
                        onClick={() => removeLine(line.id)}
                      >
                        <X size={18} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="sd-total">
                  <span>Total</span>
                  <b>₹{cartTotal}</b>
                </p>
                <button type="button" className="sd-pay-btn demo-btn demo-btn--main demo-btn--wide" onClick={() => setPayOpen(true)}>
                  Pay ₹{cartTotal} by UPI
                </button>
                <p className="sd-small">
                  Paid straight to the stall at <span className="sd-upi">{c.upi}</span>
                </p>
              </>
            ) : (
              <p className="sd-order-empty">Nothing here yet. Add a dish and it will show up here, ready to pay.</p>
            )}
          </aside>
        </main>
      )}

      {order && (
        <main className="sd-track">
          <div className="sd-track-main">
            <h1 ref={headlineRef} tabIndex={-1} aria-live="polite">
              {TRACK_STEPS[phase].headline}
            </h1>
            <ol className="sd-steps">
              {TRACK_STEPS.map((step, i) => (
                <li key={step.status} data-done={i <= phase} aria-current={i === phase ? "step" : undefined}>
                  <span className="sd-tick">{i <= phase ? <Check size={18} strokeWidth={3} aria-hidden /> : null}</span>
                  <div>
                    <b>{STATUS_LABEL[step.status]}</b>
                    {i <= phase ? <p>{step.text}</p> : null}
                  </div>
                  {i <= phase && elapsed >= step.at ? (
                    <span className="sd-step-time">{fmtClock(order.placedAt + step.at * 1000)}</span>
                  ) : null}
                </li>
              ))}
            </ol>
            <p className="sd-small">
              This demo moves to Ready by itself in about 40 seconds. Open the kitchen in another tab to move it along yourself.
            </p>
            <div className="sd-track-actions">
              <Link href="/demo/kitchen" className="demo-btn">
                See it in the kitchen
              </Link>
              <button type="button" className="sd-back-btn demo-btn" onClick={() => setOrder(null)}>
                Back to the menu
              </button>
            </div>
          </div>

          <section className="sd-token" aria-label={`Order ${order.id}`}>
            <h2>Pickup code</h2>
            <p className="sd-code">{order.otp}</p>
            <p>Show this at the counter when your order is ready.</p>
            <dl>
              <div>
                <dt>Order</dt>
                <dd>{order.id}</dd>
              </div>
              {order.lines.map((line) => (
                <div key={line.name}>
                  <dt>
                    {line.name} × {line.qty}
                  </dt>
                  <dd>₹{line.qty * line.price}</dd>
                </div>
              ))}
              <div className="sd-token-total">
                <dt>Paid by UPI</dt>
                <dd>₹{order.total}</dd>
              </div>
            </dl>
          </section>
        </main>
      )}

      {payOpen && (
        <DemoDialog labelledBy="sd-pay-title" onClose={() => setPayOpen(false)}>
          <h2 id="sd-pay-title">Pay the stall by UPI</h2>
          <dl className="sd-pay-lines">
            <div>
              <dt>To</dt>
              <dd className="sd-upi">{c.upi}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd className="sd-pay-amount">₹{cartTotal}</dd>
            </div>
          </dl>
          <p className="sd-small">This is a demo. No payment app opens and no money moves.</p>
          <div className="demo-dialog-actions">
            <button type="button" className="sd-upi-confirm demo-btn demo-btn--main" onClick={confirmPay}>
              Simulate UPI success
            </button>
            <button type="button" className="sd-upi-cancel demo-btn" onClick={() => setPayOpen(false)}>
              Cancel
            </button>
          </div>
        </DemoDialog>
      )}
    </DemoShell>
  );
}
