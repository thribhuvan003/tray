"use client";

import React from "react";
import Link from "next/link";
import {
  DEFAULT_ID,
  getCanteen,
  listCanteens,
  type TicketStatus,
} from "@/app/demo/_lib/data";
import {
  INBOX_KEY,
  STORAGE_CANTEEN,
  fmtClock,
  getSelectedCanteenId,
  getSpecials,
  hasStoredSpecials,
  readInbox,
  setSelectedCanteenId,
  setSpecials,
  subscribeStorage,
} from "@/app/demo/_lib/store";
import { DemoShell, DietMark, STATUS_LABEL, StatusTag } from "@/app/demo/_lib/demo-shell";
import "./admin.css";

type ViewId = "today" | "menu" | "staff" | "settings";

const VIEWS: { id: ViewId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "menu", label: "Menu" },
  { id: "staff", label: "Staff" },
  { id: "settings", label: "Settings" },
];

const AUDIT_LABEL: Record<string, string> = {
  ORDER: "Order",
  MENU: "Menu",
  PRICE: "Price",
  PAY: "Payment",
  PREP: "Kitchen",
};

const STAFF = [
  { name: "Stall owner", role: "Menu, prices, staff and sales", scope: "Everything" },
  { name: "Counter hand 1", role: "Kitchen board and pickup codes", scope: "Orders only" },
  { name: "Counter hand 2", role: "Kitchen board and pickup codes", scope: "Orders only" },
  { name: "Partner (family)", role: "Can see today's sales, can't change anything", scope: "Sales only" },
];

function fmtMoney(n: number) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

interface AuditEntry {
  t: string;
  type: string;
  who: string;
  msg: string;
}

type ServiceState = { open: boolean; paused: boolean };

const DEMO_REFERENCE_TS = Date.UTC(2026, 0, 1, 12, 0, 0);

export function AdminDemo() {
  const [ready, setReady] = React.useState(false);
  const [canteenId, setCanteenId] = React.useState(DEFAULT_ID);
  const [view, setView] = React.useState<ViewId>("today");
  const [menuState, setMenuState] = React.useState<Record<string, boolean>>({});
  const [priceDrafts, setPriceDrafts] = React.useState<Record<string, string>>({});
  const [savedPrices, setSavedPrices] = React.useState<Record<string, number>>({});
  const [editing, setEditing] = React.useState<Record<string, boolean>>({});
  const [priceErrors, setPriceErrors] = React.useState<Record<string, string>>({});
  const [localAudit, setLocalAudit] = React.useState<Record<string, AuditEntry[]>>({});
  const [serviceState, setServiceState] = React.useState<Record<string, ServiceState>>({});
  const [liveMessage, setLiveMessage] = React.useState("");
  // Keep the server and first browser render identical. The effect switches to
  // the live clock immediately after hydration.
  const [nowTs, setNowTs] = React.useState(DEMO_REFERENCE_TS);
  const [, forceRender] = React.useReducer((x: number) => x + 1, 0);

  React.useEffect(() => {
    setCanteenId(getSelectedCanteenId());
    setNowTs(Date.now());
    setReady(true);
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    const unsub = subscribeStorage([INBOX_KEY, STORAGE_CANTEEN, "tray_specials_"], () => {
      setCanteenId(getSelectedCanteenId());
      forceRender();
    });
    return () => {
      clearInterval(t);
      unsub();
    };
  }, []);

  const c = getCanteen(canteenId);
  // Clock text waits for the browser, whose time zone can differ from the server's.
  const clock = (ts: number) => (ready ? fmtClock(ts) : "");
  const k = c.kpis;

  const logAction = (type: string, msg: string) => {
    setLocalAudit((state) => ({
      ...state,
      [c.id]: [
        { t: fmtClock(Date.now()), type, who: "you", msg },
        ...(state[c.id] ?? []),
      ].slice(0, 12),
    }));
  };

  // ---- orders (static + live inbox) ----
  const inbox = ready
    ? readInbox()
        .filter((x) => x && x.canteenId === c.id)
        .map((x) => ({
          id: x.id,
          student: x.student || "Customer",
          items: (x.items || []).map((it) => `${it.name} × ${it.q || 1}`).join(", "),
          total: x.total || 0,
          status: (x.status || "incoming") as TicketStatus,
          time: fmtClock(x.placedAt || Date.now()),
        }))
    : [];
  // Static seed orders get times relative to now, so the book never looks stale.
  const allOrders = [
    ...inbox.slice().reverse(),
    ...c.orders.map((o, i) => ({ ...o, time: clock(nowTs - (i + 2) * 150000) })),
  ];
  const collectedTotal = allOrders.filter((o) => o.status === "collected").reduce((a, o) => a + (o.total || 0), 0);
  const inKitchenTotal = allOrders.filter((o) => o.status !== "collected").reduce((a, o) => a + (o.total || 0), 0);

  // Live ₹ today = KPI base + inbox totals for this stall (demo still “feels” live)
  const liveInboxRev = inbox.reduce((a, o) => a + (o.total || 0), 0);
  const todayRupees = k.revenue + liveInboxRev;
  const todayOrders = k.orders + inbox.length;

  const pipeline = {
    new: allOrders.filter((o) => o.status === "incoming").length,
    cooking: allOrders.filter((o) => o.status === "preparing").length,
    serve: allOrders.filter((o) => o.status === "ready").length,
  };

  // ---- specials ----
  const specialsWereStored = ready && hasStoredSpecials(c.id);
  const storedSpecials = specialsWereStored ? getSpecials(c.id) : null;
  const specials = storedSpecials ?? c.defaultSpecials;

  // ---- audit (seed rows shown relative to now) ----
  const auditRows: AuditEntry[] = [
    ...(localAudit[c.id] ?? []),
    ...c.audit.map((a, i) => ({
      t: clock(nowTs - (i + 1) * 11 * 60000),
      type: a.type.toUpperCase(),
      who: a.who,
      msg: a.msg,
    })),
  ];

  const today = ready ? new Date(nowTs).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }) : "";
  const currentService = serviceState[c.id] ?? { open: true, paused: false };
  const stallOpen = currentService.open;
  const paused = currentService.paused;

  const switchStall = (id: string) => {
    setSelectedCanteenId(id);
    setCanteenId(id);
    setLiveMessage(`Switched to ${getCanteen(id).name}`);
  };

  const updateService = (next: ServiceState) => {
    setServiceState((state) => ({ ...state, [c.id]: next }));
  };

  const announce = (message: string) => {
    setLiveMessage("");
    requestAnimationFrame(() => setLiveMessage(message));
  };

  const selectView = (nextView: ViewId) => {
    setView(nextView);
    announce(`${VIEWS.find((item) => item.id === nextView)?.label ?? nextView} view`);
  };

  const onViewKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? VIEWS.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + VIEWS.length) % VIEWS.length;
    const nextView = VIEWS[nextIndex];
    selectView(nextView.id);
    requestAnimationFrame(() => {
      document.getElementById(`ad-tab-${nextView.id}`)?.focus();
    });
  };

  return (
    <DemoShell current="owner" className="ad">
      <p className="demo-sr" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </p>

      <header className="ad-head">
        <div>
          <h1 className="ad-head-sub demo-stall">{c.name}</h1>
          <p className="ad-head-date">
            {ready ? (
              <>
                {today}, <span className="demo-num">{clock(nowTs)}</span>
              </>
            ) : (
              "Today"
            )}
          </p>
        </div>
        <div className="demo-stalls" role="tablist" aria-label="Sample stalls">
          {listCanteens().map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === c.id}
              className="ad-stall-chip demo-stall-btn"
              disabled={!ready} // a tap before hydration would be lost
              onClick={() => switchStall(x.id)}
            >
              {x.name}
            </button>
          ))}
        </div>
      </header>

      <nav className="ad-tabs-nav" aria-label="Owner pages">
        <div className="ad-tabs" role="tablist" aria-label="Owner pages">
          {VIEWS.map((v, index) => {
            const active = view === v.id;
            return (
              <button
                key={v.id}
                id={`ad-tab-${v.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={active ? `ad-panel-${v.id}` : undefined}
                tabIndex={active ? 0 : -1}
                className="ad-tab"
                onClick={() => selectView(v.id)}
                onKeyDown={(event) => onViewKeyDown(event, index)}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="ad-main">
        <div id={`ad-panel-${view}`} role="tabpanel" aria-labelledby={`ad-tab-${view}`} className="ad-panel" key={view}>
          {view === "today" && (
            <>
              <div className="ad-col">
                <section>
                  <h2>Sales today</h2>
                  <p className="ad-today-rupees">₹{fmtMoney(todayRupees)}</p>
                  <p className="ad-delta">{k.revenueDelta}</p>
                  <p className="ad-soft">
                    <b>{todayOrders}</b> orders, about <b>₹{k.avgTicket}</b> each
                  </p>
                </section>

                <section>
                  <h2>In the kitchen now</h2>
                  <dl className="ad-pipe">
                    {(
                      [
                        ["incoming", pipeline.new],
                        ["preparing", pipeline.cooking],
                        ["ready", pipeline.serve],
                      ] as const
                    ).map(([status, count]) => (
                      <div key={status}>
                        <dt>
                          <StatusTag status={status} />
                        </dt>
                        <dd>{count}</dd>
                      </div>
                    ))}
                  </dl>
                  <Link href="/demo/kitchen" className="demo-btn">
                    Open the kitchen board
                  </Link>
                </section>

                <section>
                  <h2>
                    {!stallOpen ? "The stall is closed" : paused ? "New orders are paused" : "The stall is open"}
                  </h2>
                  <p className="ad-soft">
                    {!stallOpen
                      ? "Customers can look at the menu but can't order."
                      : paused
                        ? "The kitchen can catch up. Orders already placed carry on."
                        : "Customers can order now."}{" "}
                    In this demo, this setting stays on this page.
                  </p>
                  <div className="ad-toggles">
                    <button
                      type="button"
                      className="ad-toggle demo-btn"
                      onClick={() => {
                        const next = !stallOpen;
                        updateService({ open: next, paused: next ? false : paused });
                        logAction("MENU", next ? "opened the stall for orders" : "closed the stall");
                        announce(next ? `${c.name} opened for orders` : `${c.name} closed`);
                      }}
                    >
                      {stallOpen ? "Close the stall" : "Open the stall"}
                    </button>
                    {stallOpen && (
                      <button
                        type="button"
                        className="ad-toggle ad-toggle--pause demo-btn"
                        onClick={() => {
                          const next = !paused;
                          updateService({ open: true, paused: next });
                          logAction("MENU", next ? "paused new orders" : "resumed new orders");
                          announce(next ? `${c.name} paused new orders` : `${c.name} resumed new orders`);
                        }}
                      >
                        {paused ? "Resume new orders" : "Pause new orders"}
                      </button>
                    )}
                  </div>
                </section>

                <section>
                  <h2>Selling most today</h2>
                  <ul className="ad-rows">
                    {c.topItems.slice(0, 5).map((t) => (
                      <li key={t.name} className="ad-top-row">
                        <DietMark nonVeg={t.diet === "nv"} />
                        <span>{t.name}</span>
                        <b>{t.orders} sold</b>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <div className="ad-col">
                <section>
                  <h2>Latest orders</h2>
                  <ul className="ad-rows">
                    {allOrders.map((o, i) => (
                      <li key={`${o.id}-${i}`} className="ad-order">
                        <span className="ad-order-id">{o.id}</span>
                        <StatusTag status={o.status in STATUS_LABEL ? o.status : "incoming"} />
                        <b className="ad-order-amt">₹{fmtMoney(o.total)}</b>
                        <span className="ad-order-items">{o.items}</span>
                        <span className="ad-order-who">{o.student}</span>
                        <span className="ad-order-time">{o.time}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="ad-recon">
                    <div>
                      <dt>Collected, from these {allOrders.length} orders</dt>
                      <dd>₹{fmtMoney(collectedTotal)}</dd>
                    </div>
                    <div>
                      <dt>Still in the kitchen</dt>
                      <dd>₹{fmtMoney(inKitchenTotal)}</dd>
                    </div>
                  </dl>
                  <p className="ad-soft">
                    Payments go straight to <span className="ad-vpa">{c.upi}</span>. Check each credit in your own UPI app.
                  </p>
                </section>
              </div>
            </>
          )}

          {view === "menu" && (
            <>
              <div className="ad-col">
                <section>
                  <h2>Menu</h2>
                  <p className="ad-soft">
                    On a live stall, sold-out dishes leave the customer menu. In this demo, changes stay on this page.
                  </p>
                  <ul className="ad-rows">
                    {c.menuModal.map((m, i) => {
                      const key = `${c.id}-${i}`;
                      const live = menuState[key] != null ? menuState[key] : m.live;
                      const price = savedPrices[key] != null ? savedPrices[key] : m.price;
                      const isEditing = !!editing[key];
                      return (
                        <li key={key} className="ad-menu-item">
                          <span className="ad-menu-name">
                            {m.name}
                            {live ? null : <em>Sold out</em>}
                          </span>
                          {isEditing ? (
                            <input
                              className="ad-price-input demo-input"
                              type="text"
                              value={priceDrafts[key] != null ? priceDrafts[key] : String(price)}
                              onChange={(e) => setPriceDrafts((s) => ({ ...s, [key]: e.target.value.replace(/[^0-9]/g, "") }))}
                              inputMode="numeric"
                              maxLength={6}
                              autoFocus
                              aria-label={`Price in rupees for ${m.name}`}
                              aria-invalid={Boolean(priceErrors[key])}
                              aria-describedby={priceErrors[key] ? `ad-price-error-${key}` : undefined}
                            />
                          ) : (
                            <b className="ad-menu-price">₹{fmtMoney(price)}</b>
                          )}
                          <div className="ad-menu-actions">
                            <button
                              type="button"
                              className="ad-stock-btn demo-btn"
                              aria-label={`${live ? "Mark sold out" : "Put back on menu"}: ${m.name}`}
                              onClick={() => {
                                const next = !live;
                                setMenuState((s) => ({ ...s, [key]: next }));
                                logAction("MENU", `${next ? "put " : "marked "}${m.name}${next ? " back on the menu" : " sold out"}`);
                                announce(`${m.name} ${next ? "is back on the menu" : "marked sold out"}`);
                              }}
                            >
                              {live ? "Mark sold out" : "Put back on menu"}
                            </button>
                            <button
                              type="button"
                              className="ad-edit-btn demo-btn"
                              aria-label={`${isEditing ? "Save price" : "Change price"}: ${m.name}`}
                              onClick={() => {
                                if (isEditing) {
                                  const v = parseInt(priceDrafts[key] || "", 10);
                                  if (!Number.isInteger(v) || v < 1 || v > 100000) {
                                    setPriceErrors((state) => ({
                                      ...state,
                                      [key]: "Enter a whole-rupee price between ₹1 and ₹1,00,000.",
                                    }));
                                    announce(`Price for ${m.name} was not saved`);
                                    return;
                                  }
                                  setSavedPrices((s) => ({ ...s, [key]: v }));
                                  setPriceErrors((state) => ({ ...state, [key]: "" }));
                                  logAction("PRICE", `changed ${m.name} to ₹${v}`);
                                  announce(`${m.name} price saved at ₹${v}`);
                                  setEditing((s) => ({ ...s, [key]: false }));
                                } else {
                                  setEditing((s) => ({ ...s, [key]: true }));
                                  setPriceDrafts((s) => ({ ...s, [key]: String(price) }));
                                  setPriceErrors((state) => ({ ...state, [key]: "" }));
                                }
                              }}
                            >
                              {isEditing ? "Save price" : "Change price"}
                            </button>
                          </div>
                          {priceErrors[key] && (
                            <p id={`ad-price-error-${key}`} className="demo-error ad-price-error" role="alert">
                              {priceErrors[key]}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>

              <div className="ad-col">
                <section>
                  <h2>Today&apos;s specials</h2>
                  <p className="ad-soft">The kitchen adds these. They sit at the top of the customer menu.</p>
                  <ul className="ad-rows">
                    {specials.map((s) => (
                      <li key={s.id} className="ad-special">
                        <DietMark nonVeg={s.diet === "nonveg"} />
                        <span className="ad-special-body">
                          <span className="ad-menu-name">{s.name}</span>
                          <span className="ad-soft">{s.desc}</span>
                        </span>
                        <b className="ad-menu-price">₹{s.price}</b>
                        <button
                          type="button"
                          className="ad-takeoff-btn demo-btn"
                          aria-label={`Take off menu: ${s.name}`}
                          onClick={() => {
                            const base = storedSpecials ?? specials;
                            setSpecials(
                              c.id,
                              base.filter((x) => x.id !== s.id)
                            );
                            logAction("MENU", `took ${s.name} off the specials`);
                            announce(`${s.name} removed from the specials`);
                            forceRender();
                          }}
                        >
                          Take off menu
                        </button>
                      </li>
                    ))}
                  </ul>
                  {specials.length === 0 && (
                    <div className="demo-empty">
                      <b>No specials today</b>
                      <p>Add one from Options on the kitchen board.</p>
                      <Link href="/demo/kitchen" className="demo-btn">
                        Open the kitchen board
                      </Link>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {view === "staff" && (
            <>
              <div className="ad-col">
                <section>
                  <h2>Staff</h2>
                  <p className="ad-soft">Counter staff see orders and pickup codes, never the day&apos;s sales.</p>
                  <ul className="ad-rows">
                    {STAFF.map((st) => (
                      <li key={st.name} className="ad-staff">
                        <span className="ad-menu-name">{st.name}</span>
                        <span className="ad-staff-scope">{st.scope}</span>
                        <span className="ad-soft">{st.role}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
              <div className="ad-col">
                <section>
                  <h2>Regular customers this month</h2>
                  <ul className="ad-rows">
                    {c.studentRows.map((sr, i) => (
                      <li key={sr.roll} className="ad-staff">
                        <span className="ad-menu-name">{sr.name}</span>
                        <b className="ad-menu-price">₹{fmtMoney(sr.spend)}</b>
                        <span className="ad-soft">{sr.orders} orders</span>
                        <span className="ad-reg-last">Last {clock(nowTs - (i + 2) * 9 * 60000)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}

          {view === "settings" && (
            <>
              <div className="ad-col">
                <section>
                  <h2>Where the money goes</h2>
                  <p className="ad-vpa ad-vpa--big">{c.upi}</p>
                  <p className="ad-soft">
                    Customers pay this UPI ID directly. Tray takes no commission on orders. Payment providers may charge
                    separately.
                  </p>
                </section>
              </div>
              <div className="ad-col">
                <section>
                  <h2>Activity log</h2>
                  <p className="ad-soft">Price changes and sold-out dishes are added here as you make them.</p>
                  <ul className="ad-rows">
                    {auditRows.map((a, i) => (
                      <li key={i} className="ad-audit">
                        <span className="ad-audit-t">{a.t}</span>
                        <b>{AUDIT_LABEL[a.type] ?? "Other"}</b>
                        <span className="ad-audit-msg">
                          {a.who.charAt(0).toUpperCase() + a.who.slice(1)} {a.msg}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}
        </div>
      </main>
    </DemoShell>
  );
}
