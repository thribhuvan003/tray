"use client";

import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { boardToBook, phoneToBoard } from "./flight";
import "./live-counter.css";
import {
  EARLIER,
  MAX_PER_DISH,
  MENU,
  ORDER_NUMBER,
  PICKUP_CODE,
  autoplayStep,
  initialOrder,
  orderLines,
  orderReducer,
  orderTotal,
  salesToday,
  type OrderAction,
  type OrderState,
  type Stage,
} from "./order-machine";

type View = "phone" | "board" | "book";

const HOME: Record<Stage, View> = {
  choosing: "phone",
  placed: "board",
  cooking: "board",
  ready: "board",
  collected: "book",
};
const TAP_MS = 260;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function sentenceFor(state: OrderState): string {
  const total = rupees(orderTotal(state));
  switch (state.stage) {
    case "choosing":
      return orderTotal(state) === 0
        ? "You’re the customer. Tap a dish to order it."
        : "Add another dish, or pay by UPI.";
    case "placed":
      return `Now you’re the kitchen. Check for ${total} in your own UPI app, then confirm it.`;
    case "cooking":
      return "The customer can see their food is cooking. Mark it ready when it’s done.";
    case "ready":
      return state.wrongCode
        ? "That code doesn’t match. Read it off the customer’s phone and type it again."
        : `The customer shows you ${PICKUP_CODE}. Type it to hand over the food.`;
    case "collected":
      return `Food handed over. The owner’s sales went up by ${total}.`;
  }
}

/** Identifies the control an action belongs to, so autoplay can show it being pressed. */
function controlOf(action: OrderAction): string {
  if (action.type === "add") return `add-${action.id}`;
  if (action.type === "digit") return `digit-${action.digit}`;
  return action.type;
}

const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => true,
  );

export function LiveCounter() {
  const [state, dispatch] = useReducer(orderReducer, initialOrder);
  const [mode, setMode] = useState<"auto" | "paused" | "visitor">("auto");
  const [inView, setInView] = useState(false);
  const [compact, setCompact] = useState(false);
  const [tap, setTap] = useState<string | null>(null);
  const [flight, setFlight] = useState<"board" | "book" | null>(null);
  const [peek, setPeek] = useState<{ stage: Stage; view: View } | null>(null);
  const reduced = useReducedMotion();

  const root = useRef<HTMLDivElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const flyer = useRef<HTMLDivElement>(null);
  const phoneAnchor = useRef<HTMLElement>(null);
  const boardAnchor = useRef<HTMLElement>(null);
  const bookAnchor = useRef<HTMLElement>(null);
  const shownStage = useRef<Stage>("choosing");
  const running = useRef<Animation | null>(null);
  const moveFocus = useRef(false);

  const { stage } = state;
  const total = orderTotal(state);
  const lines = orderLines(state);
  const sales = flight === "book" ? EARLIER : salesToday(state);
  const landed = stage === "collected" && flight !== "book";
  const view = peek?.stage === stage ? peek.view : HOME[stage];
  const playing = mode === "auto" && inView && !reduced;
  const sentence = sentenceFor(state);

  useEffect(() => {
    const box = stageBox.current;
    const el = root.current;
    if (!box || !el) return;
    let near = false;
    const update = () => setInView(near && !document.hidden);
    const seen = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        update();
      },
      { threshold: 0.45 },
    );
    const sized = new ResizeObserver(() =>
      setCompact(getComputedStyle(box).getPropertyValue("--lc-compact").trim() === "1"),
    );
    seen.observe(box);
    sized.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const next = autoplayStep(state);
    if (!next) {
      // The Pause button is about to go, so keep keyboard focus in the counter.
      if (document.activeElement?.closest("[data-lc-player]")) {
        root.current?.querySelector<HTMLElement>(".lc-again")?.focus({ preventScroll: true });
      }
      setMode("visitor");
      return;
    }
    const press = setTimeout(() => setTap(controlOf(next.action)), next.after - TAP_MS);
    const act = setTimeout(
      () => dispatch({ ...next.action, at: performance.now() }),
      next.after,
    );
    return () => {
      clearTimeout(press);
      clearTimeout(act);
      setTap(null);
    };
  }, [playing, state]);

  useLayoutEffect(() => {
    if (shownStage.current === stage) return;
    shownStage.current = stage;

    if (moveFocus.current) {
      moveFocus.current = false;
      root.current
        ?.querySelector<HTMLElement>("[data-lc-next]")
        ?.focus({ preventScroll: true });
    }

    if (stage === "choosing") {
      running.current?.cancel();
      return;
    }
    if (reduced || (stage !== "placed" && stage !== "collected")) return;

    const paper = flyer.current;
    const base = track.current?.getBoundingClientRect();
    const spot = (el: HTMLElement | null) => {
      const rect = el!.getBoundingClientRect();
      return { x: rect.left - base!.left, y: rect.top - base!.top };
    };
    if (!paper || !base) return;

    running.current?.cancel();
    const toBoard = stage === "placed";
    const { keyframes, ms } = toBoard
      ? phoneToBoard(spot(phoneAnchor.current), spot(boardAnchor.current))
      : boardToBook(spot(boardAnchor.current), spot(bookAnchor.current));
    const animation = paper.animate(keyframes, { duration: ms, fill: "both" });
    running.current = animation;
    setFlight(toBoard ? "board" : "book");
    animation.onfinish = () => {
      setFlight(null);
    };
    animation.oncancel = () => {
      if (running.current === animation) setFlight(null);
    };
  }, [stage, reduced]);

  useEffect(
    () => () => {
      const animation = running.current;
      if (!animation) return;
      animation.onfinish = null;
      animation.oncancel = null;
      animation.cancel();
    },
    [],
  );

  const act = (action: OrderAction) => {
    const timed = { ...action, at: performance.now() };
    moveFocus.current = orderReducer(state, timed).stage !== stage;
    dispatch(timed);
  };

  const takeOver = (event: SyntheticEvent) => {
    if ((event.target as Element).closest("[data-lc-player]")) return;
    setMode("visitor");
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (stage !== "ready" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) act({ type: "digit", digit: event.key });
    else if (event.key === "Backspace") act({ type: "erase" });
  };

  const away = (panel: View) => compact && view !== panel;
  const pressed = (control: string) => (tap === control ? "" : undefined);

  const ticket = (
    <Ticket total={total} lines={lines} paid={stage !== "placed"} />
  );

  return (
    <div
      ref={root}
      className="lc-root"
      role="group"
      aria-label="Try a sample order at Guru Meals"
      onClickCapture={takeOver} // not pointerdown: a scroll that starts here is not a takeover
      onKeyDownCapture={takeOver}
      onKeyDown={onKeyDown}
    >
      <div className="lc-switch" role="group" aria-label="Choose what to look at">
        <SwitchButton
          label="Phone"
          status={stage === "ready" ? `Code ${PICKUP_CODE}` : PHONE_STATUS[stage]}
          icon={<PhoneIcon />}
          current={view === "phone"}
          waiting={HOME[stage] === "phone"}
          onPress={() => setPeek({ stage, view: "phone" })}
        />
        <SwitchButton
          label="Kitchen"
          status={BOARD_STATUS[stage]}
          icon={<TicketIcon />}
          current={view === "board"}
          waiting={HOME[stage] === "board"}
          onPress={() => setPeek({ stage, view: "board" })}
        />
        <SwitchButton
          label="Sales"
          status={rupees(sales.total)}
          icon={<BookIcon />}
          current={view === "book"}
          waiting={HOME[stage] === "book"}
          onPress={() => setPeek({ stage, view: "book" })}
        />
      </div>

      <div ref={stageBox} className="lc-stage">
        <div ref={track} className="lc-track" data-view={view}>
          <div className="lc-wire" aria-hidden="true" />

          <section className="lc-phone" aria-label="Customer’s phone" inert={away("phone")}>
            <i ref={phoneAnchor} className="lc-anchor lc-anchor-phone" />
            <div className="lc-screen">
              <header className="lc-phone-top">
                <b>Guru Meals</b>
                <span>{stage === "choosing" ? "Menu" : `Order ${ORDER_NUMBER}`}</span>
              </header>
              {stage === "choosing" ? (
                <>
                  <ul className="lc-menu">
                    {MENU.map((dish) => {
                      const count = state.cart[dish.id] ?? 0;
                      return (
                        <li key={dish.id} data-chosen={count > 0 || undefined}>
                          <span className="lc-dish">
                            <b>{dish.name}</b>
                            <span>{rupees(dish.price)}</span>
                          </span>
                          {count > 0 ? (
                            <>
                              <button
                                type="button"
                                className="lc-step lc-minus"
                                aria-label={`Remove one ${dish.name}`}
                                onClick={(event) => {
                                  // This button goes with the last one, so hand focus on.
                                  if (count === 1) {
                                    event.currentTarget
                                      .closest("li")
                                      ?.querySelector<HTMLElement>(".lc-plus")
                                      ?.focus({ preventScroll: true });
                                  }
                                  act({ type: "remove", id: dish.id });
                                }}
                              >
                                <MinusIcon />
                              </button>
                              <span className="lc-count">{count}</span>
                            </>
                          ) : null}
                          <button
                            type="button"
                            className="lc-step lc-plus"
                            aria-label={`Add ${dish.name}, ${rupees(dish.price)}`}
                            aria-disabled={count === MAX_PER_DISH || undefined}
                            data-hot={(total === 0 && dish.id === "dosa") || undefined}
                            data-lc-next={dish.id === "dosa" ? "" : undefined}
                            data-tap={pressed(`add-${dish.id}`)}
                            onClick={() => act({ type: "add", id: dish.id })}
                          >
                            <PlusIcon />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    className="lc-press lc-pay"
                    aria-disabled={total === 0 || undefined}
                    data-tap={pressed("place")}
                    onClick={() => act({ type: "place" })}
                  >
                    Pay {rupees(total)} by UPI
                  </button>
                </>
              ) : (
                <PhoneProgress stage={stage} total={total} />
              )}
            </div>
          </section>

          <section className="lc-board" aria-label="Kitchen board" inert={away("board")}>
            <p className="lc-board-sign" data-quiet={HOME[stage] === "board" || undefined}>
              <b>Guru Meals</b>
              <span>{stage === "collected" ? "No orders waiting" : "Kitchen orders hang here"}</span>
            </p>
            <div className="lc-hang" data-away={flight === "board" || undefined}>
              <i ref={boardAnchor} className="lc-anchor" />
              {stage === "placed" || stage === "cooking" || stage === "ready" ? ticket : null}
            </div>
            <div className="lc-work">
              {stage === "placed" ? (
                <div className="lc-credit">
                  <span>Your own UPI app</span>
                  <b>
                    <CheckIcon /> {rupees(total)} received
                  </b>
                </div>
              ) : null}
              {stage === "placed" || stage === "cooking" ? (
                <button
                  key="staff"
                  type="button"
                  className="lc-press"
                  data-lc-next=""
                  data-tap={pressed(stage === "placed" ? "confirm" : "ready")}
                  onClick={() => act({ type: stage === "placed" ? "confirm" : "ready" })}
                >
                  {stage === "placed" ? "Confirm and start cooking" : "Mark food ready"}
                </button>
              ) : null}
              {stage === "ready" ? (
                <div
                  className="lc-code"
                  role="group"
                  aria-label="Pickup code, four digits"
                  tabIndex={-1}
                  data-lc-next=""
                >
                  <div className="lc-boxes" data-wrong={state.wrongCode || undefined}>
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} data-next={i === state.entry.length || undefined}>
                        {state.entry[i] ?? ""}
                      </span>
                    ))}
                    <button
                      type="button"
                      className="lc-erase"
                      aria-label="Erase last digit"
                      onClick={() => act({ type: "erase" })}
                    >
                      <EraseIcon />
                    </button>
                  </div>
                  {state.wrongCode ? (
                    <p className="lc-wrong">Wrong code. Check the phone.</p>
                  ) : null}
                  <div className="lc-keys">
                    {KEYS.map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        data-tap={pressed(`digit-${digit}`)}
                        onClick={() => act({ type: "digit", digit })}
                      >
                        {digit}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section
            className="lc-book"
            aria-label="Owner’s sales today"
            inert={away("book")}
            tabIndex={-1}
            data-lc-next={stage === "collected" ? "" : undefined}
          >
            <div className="lc-page">
              <h3>Sales today</h3>
              <p className="lc-book-note">Sample figures</p>
              <dl>
                <div>
                  <dt>Orders 1 to {EARLIER.orders}</dt>
                  <dd>{rupees(EARLIER.total)}</dd>
                </div>
                <div className="lc-new-row" data-in={landed || undefined}>
                  <dt>{landed ? `Order ${ORDER_NUMBER}` : ""}</dt>
                  <dd>{landed ? rupees(total) : ""}</dd>
                </div>
                <div className="lc-sum">
                  <dt>{sales.orders} orders</dt>
                  <dd>
                    <span key={sales.total} data-rise={landed || undefined}>
                      {rupees(sales.total)}
                    </span>
                  </dd>
                </div>
              </dl>
              <div className="lc-stub" aria-hidden="true">
                <i ref={bookAnchor} className="lc-anchor" />
                {landed ? <div className="lc-stub-paper">{ticket}</div> : null}
              </div>
            </div>
          </section>

          <div
            ref={flyer}
            className="lc-flyer"
            data-flight={flight ?? undefined}
            aria-hidden="true"
          >
            {stage === "choosing" ? null : ticket}
          </div>
        </div>
      </div>

      <div className="lc-ledge">
        <p className="lc-sentence" aria-live={playing ? "off" : "polite"} aria-atomic="true">
          {sentence}
        </p>
        <div className="lc-player">
          {reduced || mode === "visitor" ? null : (
            <button
              type="button"
              data-lc-player=""
              onClick={() => setMode(mode === "auto" ? "paused" : "auto")}
            >
              {mode === "auto" ? <PauseIcon /> : <PlayIcon />}
              {mode === "auto" ? "Pause" : "Play"}
            </button>
          )}
          <button
            type="button"
            className="lc-again"
            data-hot={stage === "collected" || undefined}
            onClick={() => {
              setPeek(null);
              dispatch({ type: "restart" });
            }}
          >
            <AgainIcon />
            Start again
          </button>
        </div>
      </div>
    </div>
  );
}

const PHONE_STATUS: Record<Exclude<Stage, "ready">, string> = {
  choosing: "Choosing",
  placed: "Sent",
  cooking: "Waiting",
  collected: "Collected",
};
const BOARD_STATUS: Record<Stage, string> = {
  choosing: "No orders",
  placed: "New order",
  cooking: "Cooking",
  ready: "Ready",
  collected: "No orders",
};

type Lines = ReturnType<typeof orderLines>;

function Ticket({ total, lines, paid }: { total: number; lines: Lines; paid: boolean }) {
  return (
    <div className="lc-ticket">
      <span className="lc-clip" aria-hidden="true" />
      <div className="lc-paper">
        <h3>Order {ORDER_NUMBER}</h3>
        <ul>
          {lines.map((line) => (
            <li key={line.id}>
              <b>{line.count}</b> {line.name}
            </li>
          ))}
        </ul>
        <p>
          <span>Total</span> <b>{rupees(total)}</b>
        </p>
        {paid ? <em className="lc-stamp">Paid</em> : null}
      </div>
    </div>
  );
}

function PhoneProgress({ stage, total }: { stage: Stage; total: number }) {
  return (
    <div className="lc-progress">
      <div className="lc-progress-main" key={stage}>
        {stage === "placed" ? (
          <>
            <SentIcon />
            <h3>Order sent</h3>
            <p>The stall is checking your {rupees(total)} payment.</p>
          </>
        ) : null}
        {stage === "cooking" ? (
          <>
            <PanIcon />
            <h3>Your food is cooking</h3>
            <p>You’ll get a pickup code when it’s ready.</p>
          </>
        ) : null}
        {stage === "ready" ? (
          <>
            <h3>Your food is ready</h3>
            <strong className="lc-pickup">{PICKUP_CODE}</strong>
            <p>Show this code at the counter.</p>
          </>
        ) : null}
        {stage === "collected" ? (
          <>
            <CheckIcon />
            <h3>Collected</h3>
            <p>Enjoy your meal.</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

function SwitchButton(props: {
  label: string;
  status: string;
  icon: ReactNode;
  current: boolean;
  waiting: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.current}
      data-waiting={(props.waiting && !props.current) || undefined}
      onClick={props.onPress}
    >
      {props.icon}
      <span>
        <b>{props.label}</b>
        <span>{props.status}</span>
      </span>
    </button>
  );
}

function Icon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={`lc-icon ${className ?? ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
const MinusIcon = () => <Icon><path d="M5 12h14" /></Icon>;
const PauseIcon = () => <Icon><path d="M9 5v14M15 5v14" /></Icon>;
const PlayIcon = () => <Icon><path d="M7 4.5v15l12-7.5z" /></Icon>;
const AgainIcon = () => <Icon><path d="M4 5v5h5M4.6 10a8 8 0 1 1-.5 4" /></Icon>;
const CheckIcon = () => <Icon className="lc-check"><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.7L16 9.5" /></Icon>;
const EraseIcon = () => <Icon><path d="M9 6h11v12H9l-6-6zM12.5 10l4 4M16.5 10l-4 4" /></Icon>;
const PhoneIcon = () => <Icon><rect x="6.5" y="3" width="11" height="18" rx="2.5" /><path d="M11 18h2" /></Icon>;
const TicketIcon = () => <Icon><path d="M2 4h20M6 4v16l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5V4M9.5 9h5M9.5 13h5" /></Icon>;
const BookIcon = () => <Icon><path d="M5 3h14v18H5zM5 7h14M8.5 11.5h7M8.5 15.5h7" /></Icon>;
const SentIcon = () => <Icon className="lc-big"><path d="M5 3h14v18l-2.3-1.600L14.3 21 12 19.4 9.7 21l-2.4-1.600L5 21zM9 8h6M9 12h6" /></Icon>;

function PanIcon() {
  return (
    <svg
      className="lc-pan"
      viewBox="0 0 96 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M26 24c-5-6 5-9 0-16M40 24c-5-6 5-9 0-16M54 24c-5-6 5-9 0-16" />
      <path className="lc-dosa" d="M16 38c4-7 44-7 48 0" />
      <path d="M6 40h68l18-6M10 40c3 12 10 16 18 16h24c8 0 15-4 18-16" />
    </svg>
  );
}
