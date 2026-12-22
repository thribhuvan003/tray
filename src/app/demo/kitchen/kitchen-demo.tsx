"use client";

import React from "react";
import Link from "next/link";
import { Bell, BellOff, SlidersHorizontal } from "lucide-react";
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
  getSelectedCanteenId,
  getSpecials,
  readInbox,
  setSelectedCanteenId,
  setSpecials,
  subscribeStorage,
  updateInboxStatus,
} from "@/app/demo/_lib/store";
import { DemoDialog, DemoShell, DietMark, STATUS_LABEL, StatusTag } from "@/app/demo/_lib/demo-shell";
import "./kitchen.css";

type Segment = "new" | "cooking" | "serve";

interface QueueTicket {
  id: string;
  items: { name: string; diet: TicketDiet; tgt: number; q: number }[];
  total: number;
  otp: string;
  status: TicketStatus;
  placedAt: number;
  target: number;
  student: string;
  fromInbox: boolean;
}

function fmtElapsed(sec: number) {
  sec = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

function fmtClockSec(ts: number) {
  const d = new Date(ts);
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")} ${ampm}`;
}

function buildTickets(
  c: Canteen,
  overrides: Record<string, TicketStatus>,
  includeStoredInbox: boolean,
  nowTs: number
): QueueTicket[] {
  const base: QueueTicket[] = c.kitchenTickets.map((t) => ({
    id: t.id,
    items: t.items.map((it) => ({ name: it.name, diet: it.diet || "veg", tgt: it.tgt || 6, q: it.q || 1 })),
    total: t.total,
    otp: t.otp,
    status: t.status,
    placedAt: nowTs - (t.elapsedSec || 90) * 1000,
    target: t.items.reduce((a, it) => Math.max(a, it.tgt || 6), 0) * 60,
    student: t.student,
    fromInbox: false,
  }));
  const inbox: QueueTicket[] = (includeStoredInbox ? readInbox() : [])
    .filter((x) => x && x.canteenId === c.id)
    .map((x) => ({
      id: x.id,
      items: (x.items || []).map((it) => ({ name: it.name, diet: it.diet || "veg", tgt: it.tgt || 6, q: it.q || 1 })),
      total: x.total || 0,
      otp: x.otp || "0000",
      status: x.status || "incoming",
      placedAt: x.placedAt || nowTs,
      target: (x.items || []).reduce((a, it) => Math.max(a, it.tgt || 6), 6) * 60,
      student: x.student || "Customer",
      fromInbox: true,
    }));
  const seen: Record<string, boolean> = {};
  return inbox
    .concat(base)
    .filter((t) => {
      if (seen[t.id]) return false;
      seen[t.id] = true;
      return true;
    })
    .map((t) => ({ ...t, status: overrides[t.id] || t.status }));
}

/** Short kitchen chime via Web Audio — no asset files. */
function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const tones = [880, 1174.7];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02 + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28 + i * 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + 0.35 + i * 0.14);
    });
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    /* ignore — autoplay / unsupported */
  }
}

function Ticket({ t, late = false, children }: { t: QueueTicket; late?: boolean; children: React.ReactNode }) {
  return (
    <article className="kd-ticket" aria-label={`Order ${t.id}`}>
      <div className="kd-ticket-top">
        <span className="kd-ticket-id">{t.id}</span>
        {late ? <span className="kd-late">Late</span> : null}
        <span className="kd-ticket-meta">{t.student}</span>
      </div>
      <ul className="kd-ticket-items">
        {t.items.map((it, i) => (
          <li key={i} className="kd-item">
            <span className="kd-item-q">{it.q} ×</span>
            <span>{it.name}</span>
            <DietMark nonVeg={it.diet === "nonveg"} />
          </li>
        ))}
      </ul>
      <div className="kd-ticket-foot">{children}</div>
    </article>
  );
}

function LaneHead({ status, count }: { status: TicketStatus; count: number }) {
  return (
    <h2 className="kd-lane-head">
      <StatusTag status={status} />
      <span className="kd-lane-count">{count}</span>
    </h2>
  );
}

export function KitchenDemo() {
  const [ready, setReady] = React.useState(false);
  const [canteenId, setCanteenId] = React.useState(DEFAULT_ID);
  const [overrides, setOverrides] = React.useState<Record<string, TicketStatus>>({});
  const [otpEntries, setOtpEntries] = React.useState<Record<string, string>>({});
  const [otpErrors, setOtpErrors] = React.useState<Record<string, boolean>>({});
  const [specialOpen, setSpecialOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [segment, setSegment] = React.useState<Segment>("new");
  const [soundOn, setSoundOn] = React.useState(true);
  const [chimeFlash, setChimeFlash] = React.useState(false);
  const [spName, setSpName] = React.useState("");
  const [spDesc, setSpDesc] = React.useState("");
  const [spPrice, setSpPrice] = React.useState("120");
  const [spPrep, setSpPrep] = React.useState("6");
  const [spDiet, setSpDiet] = React.useState<TicketDiet>("veg");
  const [pushedToast, setPushedToast] = React.useState(false);
  const [nowTs, setNowTs] = React.useState(() => Date.now());
  const toastT = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const chimeT = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenIncoming = React.useRef<Set<string>>(new Set());
  const bootstrapped = React.useRef(false);
  const [, forceRender] = React.useReducer((x: number) => x + 1, 0);

  React.useEffect(() => {
    const id = getSelectedCanteenId();
    const c = getCanteen(id);
    setCanteenId(id);
    setSpName(c.spDefaults.name);
    setSpDesc(c.spDefaults.desc);
    setSpPrice(String(c.spDefaults.price));
    setSpPrep(String(c.spDefaults.prep));
    setSpDiet(c.spDefaults.diet);
    setReady(true);
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    const unsub = subscribeStorage([INBOX_KEY, STORAGE_CANTEEN], () => {
      setCanteenId(getSelectedCanteenId());
      forceRender();
    });
    return () => {
      clearInterval(t);
      unsub();
      if (toastT.current) clearTimeout(toastT.current);
      if (chimeT.current) clearTimeout(chimeT.current);
    };
  }, []);

  const c = getCanteen(canteenId);
  // Seed tickets are rendered on the server to reserve the live board's final
  // layout. Browser-only inbox tickets are merged after hydration.
  const tickets = buildTickets(c, overrides, ready, nowTs);

  const setStatus = (t: QueueTicket, next: TicketStatus) => {
    setOverrides((s) => ({ ...s, [t.id]: next }));
    if (t.fromInbox) updateInboxStatus(t.id, next);
  };

  const byOldest = (a: QueueTicket, b: QueueTicket) => a.placedAt - b.placedAt;
  const incoming = tickets.filter((t) => t.status === "incoming").sort(byOldest);
  const preparing = tickets.filter((t) => t.status === "preparing").sort(byOldest);
  const readyLane = tickets.filter((t) => t.status === "ready").sort(byOldest);
  const collected = tickets
    .filter((t) => t.status === "collected")
    .sort((a, b) => b.placedAt - a.placedAt)
    .slice(0, 8);

  const isLate = (t: QueueTicket) => (nowTs - t.placedAt) / 1000 > t.target;

  // New-order chime: after first paint, any new incoming id rings once.
  const incomingKey = incoming.map((t) => t.id).join("|");
  React.useEffect(() => {
    if (!ready) return;
    const ids = incomingKey ? incomingKey.split("|") : [];
    if (!bootstrapped.current) {
      ids.forEach((id) => seenIncoming.current.add(id));
      bootstrapped.current = true;
      return;
    }
    const fresh = ids.filter((id) => !seenIncoming.current.has(id));
    ids.forEach((id) => seenIncoming.current.add(id));
    if (fresh.length === 0) return;
    if (soundOn) playChime();
    setChimeFlash(true);
    if (chimeT.current) clearTimeout(chimeT.current);
    chimeT.current = setTimeout(() => setChimeFlash(false), 2400);
    setSegment("new");
  }, [ready, incomingKey, soundOn]);

  const pushSpecialNow = () => {
    const name = spName.trim();
    if (!name) return;
    const existing = getSpecials(c.id);
    setSpecials(
      c.id,
      existing.concat([
        {
          id: `k-${Date.now()}`,
          name,
          desc: spDesc.trim() || "Kitchen special",
          price: Math.max(5, parseInt(spPrice, 10) || 120),
          prep: Math.max(1, parseInt(spPrep, 10) || 6),
          diet: spDiet === "nonveg" ? "nonveg" : "veg",
          icon: name.charAt(0).toUpperCase(),
          addedAt: Date.now(),
        },
      ])
    );
    setSpecialOpen(false);
    setSheetOpen(false);
    setPushedToast(true);
    if (toastT.current) clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setPushedToast(false), 3200);
  };

  const switchCanteen = (id: string) => {
    setSelectedCanteenId(id);
    setCanteenId(id);
    setOverrides({});
    setOtpEntries({});
    setOtpErrors({});
    seenIncoming.current = new Set();
    bootstrapped.current = false;
    const next = getCanteen(id);
    setSpName(next.spDefaults.name);
    setSpDesc(next.spDefaults.desc);
    setSpPrice(String(next.spDefaults.price));
    setSpPrep(String(next.spDefaults.prep));
    setSpDiet(next.spDefaults.diet);
  };

  const handOver = (event: React.FormEvent, t: QueueTicket) => {
    event.preventDefault();
    const matches = (otpEntries[t.id] || "") === t.otp;
    if (matches) setStatus(t, "collected");
    setOtpErrors((s) => ({ ...s, [t.id]: !matches }));
  };

  const tabs: { id: Segment; label: string; count: number; alert?: boolean }[] = [
    { id: "new", label: STATUS_LABEL.incoming, count: incoming.length, alert: incoming.some(isLate) },
    { id: "cooking", label: STATUS_LABEL.preparing, count: preparing.length, alert: preparing.some(isLate) },
    { id: "serve", label: STATUS_LABEL.ready, count: readyLane.length },
  ];

  return (
    <DemoShell current="kitchen" className="kd">
      <header className="kd-head">
        <h1 className="kd-brand">
          <span className="demo-stall">{c.name}</span> <span className="kd-brand-sub">Kitchen board</span>
        </h1>
        <div className="kd-head-meta">
          <span className="kd-clock">{ready ? fmtClockSec(nowTs) : ""}</span>
          <button
            type="button"
            className="kd-sound-btn demo-btn"
            data-on={soundOn ? "true" : "false"}
            onClick={() => {
              setSoundOn((v) => {
                if (!v) playChime();
                return !v;
              });
            }}
          >
            {soundOn ? <Bell size={18} aria-hidden /> : <BellOff size={18} aria-hidden />}
            {soundOn ? "Sound on" : "Sound off"}
          </button>
          <button type="button" className="kd-more-btn demo-btn" onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal size={18} aria-hidden />
            Options
          </button>
        </div>
      </header>

      <div className="kd-chime-banner" data-show={chimeFlash ? "true" : "false"} role="status">
        {chimeFlash ? "New order. It is in the New list." : ""}
      </div>

      {/* Phones show one list at a time */}
      <nav className="kd-tabs" aria-label="Order lists">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="kd-tab"
            data-seg={tab.id}
            data-active={segment === tab.id ? "true" : "false"}
            aria-pressed={segment === tab.id}
            onClick={() => setSegment(tab.id)}
          >
            <span className="kd-tab-count">{tab.count}</span>
            <span>{tab.label}</span>
            {tab.alert ? <span className="kd-tab-late">Late</span> : null}
          </button>
        ))}
      </nav>

      <main className="kd-main">
        <section className="kd-lane" data-active={segment === "new" ? "true" : "false"} aria-label="New orders">
          <LaneHead status="incoming" count={incoming.length} />
          {incoming.map((t) => (
            <Ticket key={t.id} t={t} late={isLate(t)}>
              <p className="kd-timer">
                Waiting <b>{fmtElapsed((nowTs - t.placedAt) / 1000)}</b>
              </p>
              <button
                type="button"
                className="kd-cta kd-cta--start"
                disabled={!ready} // a tap before hydration would be lost
                aria-label={`Start cooking ${t.id}`}
                onClick={() => setStatus(t, "preparing")}
              >
                Start cooking
              </button>
            </Ticket>
          ))}
          {ready && incoming.length === 0 && (
            <div className="demo-empty">
              <b>No new orders</b>
              <p>Orders from the customer demo arrive here.</p>
              <Link href="/demo/student" className="demo-btn">
                Place an order
              </Link>
            </div>
          )}
        </section>

        <section className="kd-lane" data-active={segment === "cooking" ? "true" : "false"} aria-label="Cooking">
          <LaneHead status="preparing" count={preparing.length} />
          {preparing.map((t) => {
            const elapsedSec = (nowTs - t.placedAt) / 1000;
            const late = isLate(t);
            return (
              <Ticket key={t.id} t={t} late={late}>
                <p className="kd-timer">
                  <b>{fmtElapsed(elapsedSec)}</b> of {fmtElapsed(t.target)} target
                </p>
                <div className="kd-progress" data-late={late} aria-hidden>
                  <i style={{ width: `${Math.min(100, (elapsedSec / t.target) * 100).toFixed(1)}%` }} />
                </div>
                {/* demo-verify matches this text exactly; CSS shows it as "Ready". */}
                <button
                  type="button"
                  className="kd-cta kd-cta--ready"
                  disabled={!ready}
                  aria-label={`Ready, ${t.id}`}
                  onClick={() => setStatus(t, "ready")}
                >
                  READY
                </button>
              </Ticket>
            );
          })}
          {ready && preparing.length === 0 && (
            <div className="demo-empty">
              <b>Nothing is cooking</b>
              <p>Start an order from the New list and it moves here.</p>
            </div>
          )}
        </section>

        <section className="kd-lane" data-active={segment === "serve" ? "true" : "false"} aria-label="Ready">
          <LaneHead status="ready" count={readyLane.length} />
          {readyLane.map((t) => {
            const err = !!otpErrors[t.id];
            const fieldId = `kd-code-${t.id}`;
            return (
              <Ticket key={t.id} t={t}>
                <form onSubmit={(e) => handOver(e, t)}>
                  <label className="kd-otp-label" htmlFor={fieldId}>
                    Customer&apos;s pickup code <span>(sample: {t.otp})</span>
                  </label>
                  <div className="kd-otp-row">
                    <input
                      id={fieldId}
                      className="kd-otp-input"
                      value={otpEntries[t.id] || ""}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
                        setOtpEntries((s) => ({ ...s, [t.id]: v }));
                        setOtpErrors((s) => ({ ...s, [t.id]: false }));
                      }}
                      maxLength={4}
                      inputMode="numeric"
                      autoComplete="off"
                      aria-invalid={err}
                      aria-describedby={err ? `${fieldId}-error` : undefined}
                    />
                    <button type="submit" className="kd-cta kd-cta--serve" aria-label={`Collected, ${t.id}`}>
                      Collected
                    </button>
                  </div>
                  {err && (
                    <p id={`${fieldId}-error`} className="demo-error kd-otp-err" role="alert">
                      That code doesn&apos;t match {t.id}. Check the customer&apos;s phone and enter all four digits.
                    </p>
                  )}
                </form>
              </Ticket>
            );
          })}
          {ready && readyLane.length === 0 && (
            <div className="demo-empty">
              <b>Nothing waiting for pickup</b>
              <p>Mark a cooking order ready and it moves here.</p>
            </div>
          )}
        </section>

        {ready && collected.length > 0 && (
          <section className="kd-history" aria-label="Collected orders">
            <LaneHead status="collected" count={collected.length} />
            <ul className="kd-history-row">
              {collected.map((t) => (
                <li key={t.id} className="kd-history-chip">
                  {t.id} <b>₹{t.total}</b>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {sheetOpen && (
        <DemoDialog labelledBy="kd-options-title" onClose={() => setSheetOpen(false)}>
          <h2 id="kd-options-title">Options</h2>
          <div>
            <h3>Stall</h3>
            <div className="demo-stalls">
              {listCanteens().map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="kd-canteen-btn demo-stall-btn"
                  aria-pressed={x.id === c.id}
                  onClick={() => switchCanteen(x.id)}
                >
                  {x.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3>Menu</h3>
            <button
              type="button"
              className="kd-special-open demo-btn demo-btn--wide"
              onClick={() => {
                setSheetOpen(false);
                setSpecialOpen(true);
              }}
            >
              Add a special for today
            </button>
          </div>
          <button type="button" className="kd-sheet-close demo-btn" onClick={() => setSheetOpen(false)}>
            Close
          </button>
        </DemoDialog>
      )}

      {specialOpen && (
        <DemoDialog labelledBy="kd-special-title" onClose={() => setSpecialOpen(false)}>
          <div>
            <h2 id="kd-special-title">Add a special for today</h2>
            <p>It shows at the top of the customer menu straight away.</p>
          </div>
          <form
            className="kd-special-form"
            onSubmit={(e) => {
              e.preventDefault();
              pushSpecialNow();
            }}
          >
            <label className="demo-field">
              Dish name
              <input value={spName} required onChange={(e) => setSpName(e.target.value)} />
            </label>
            <label className="demo-field">
              Short description
              <input value={spDesc} onChange={(e) => setSpDesc(e.target.value)} />
            </label>
            <div className="kd-special-row">
              <label className="demo-field">
                Price in ₹
                <input
                  value={spPrice}
                  onChange={(e) => setSpPrice(e.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                />
              </label>
              <label className="demo-field">
                Minutes to cook
                <input
                  value={spPrep}
                  onChange={(e) => setSpPrep(e.target.value.replace(/[^0-9]/g, ""))}
                  inputMode="numeric"
                />
              </label>
            </div>
            <div className="demo-stalls" role="group" aria-label="Veg or non-veg">
              {(["veg", "nonveg"] as const).map((diet) => (
                <button
                  key={diet}
                  type="button"
                  className="demo-stall-btn"
                  aria-pressed={spDiet === diet}
                  onClick={() => setSpDiet(diet)}
                >
                  {diet === "nonveg" ? "Non-veg" : "Veg"}
                </button>
              ))}
            </div>
            <div className="demo-dialog-actions">
              <button type="submit" className="kd-green-btn demo-btn demo-btn--main">
                Add to the menu
              </button>
              <button type="button" className="kd-cancel-btn demo-btn" onClick={() => setSpecialOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </DemoDialog>
      )}

      <div role="status">
        {pushedToast ? <p className="kd-toast">Added. It is on the customer menu now.</p> : null}
      </div>
    </DemoShell>
  );
}
