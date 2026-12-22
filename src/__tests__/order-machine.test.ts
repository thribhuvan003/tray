import { describe, expect, it } from "vitest";
import {
  EARLIER,
  PICKUP_CODE,
  STEP_GUARD_MS,
  autoplayStep,
  initialOrder,
  orderReducer,
  orderTotal,
  salesToday,
  type OrderAction,
  type OrderState,
} from "@/components/landing/live-counter/order-machine";

const run = (actions: OrderAction[], from: OrderState = initialOrder) =>
  actions.reduce(orderReducer, from);

const digits = (code: string): OrderAction[] =>
  [...code].map((digit) => ({ type: "digit", digit }));

const wrongCode = "1111";
const choose: OrderAction[] = [
  { type: "add", id: "dosa" },
  { type: "add", id: "coffee" },
];
const placed = run([...choose, { type: "place" }]);
const cooking = run([{ type: "confirm" }], placed);
const ready = run([{ type: "ready" }], cooking);
const collected = run(digits(PICKUP_CODE), ready);

describe("choosing", () => {
  it("adds up the real prices", () => {
    expect(orderTotal(run(choose))).toBe(95);
    expect(orderTotal(run([...choose, { type: "add", id: "coffee" }]))).toBe(120);
  });

  it("removes a dish but never goes below zero", () => {
    const state = run([...choose, { type: "remove", id: "coffee" }]);
    expect(orderTotal(state)).toBe(70);
    expect(orderReducer(state, { type: "remove", id: "coffee" })).toBe(state);
  });

  it("stops at nine of one dish", () => {
    const nine = run(Array.from({ length: 12 }, () => ({ type: "add", id: "coffee" }) as const));
    expect(orderTotal(nine)).toBe(225);
  });

  it("cannot pay for an empty order", () => {
    expect(orderReducer(initialOrder, { type: "place" })).toBe(initialOrder);
  });
});

describe("the order's path", () => {
  it("goes choosing, placed, cooking, ready, collected", () => {
    expect([initialOrder, placed, cooking, ready, collected].map((s) => s.stage)).toEqual([
      "choosing",
      "placed",
      "cooking",
      "ready",
      "collected",
    ]);
  });

  it("returns the same state for anything out of order", () => {
    const all: OrderAction[] = [
      { type: "add", id: "dosa" },
      { type: "remove", id: "dosa" },
      { type: "place" },
      { type: "confirm" },
      { type: "ready" },
      { type: "digit", digit: "4" },
      { type: "erase" },
    ];
    const allowed: Array<[OrderState, string[]]> = [
      [run(choose), ["add", "remove", "place"]],
      [placed, ["confirm"]],
      [cooking, ["ready"]],
      [ready, ["digit", "erase"]],
      [collected, []],
    ];
    for (const [state, ok] of allowed) {
      for (const action of all.filter((a) => !ok.includes(a.type))) {
        expect(orderReducer(state, action), `${action.type} in ${state.stage}`).toBe(state);
      }
    }
  });

  it("ignores the second tap of a double tap, even on the button that replaced the first", () => {
    const at = 10_000;
    const once = orderReducer(placed, { type: "confirm", at });
    expect(once.stage).toBe("cooking");
    expect(orderReducer(once, { type: "ready", at: at + STEP_GUARD_MS - 1 })).toBe(once);
    expect(orderReducer(once, { type: "ready", at: at + STEP_GUARD_MS }).stage).toBe("ready");
  });

  it("ignores a stray digit from a double tap on ready", () => {
    const state = orderReducer(cooking, { type: "ready", at: 5_000 });
    expect(orderReducer(state, { type: "digit", digit: "4", at: 5_100 })).toBe(state);
  });
});

describe("the pickup code", () => {
  it("flags a wrong code, stays ready and clears the entry", () => {
    const state = run(digits(wrongCode), ready);
    expect(state).toMatchObject({ stage: "ready", wrongCode: true, entry: "" });
  });

  it("accepts the right code after a wrong one", () => {
    const retry = run(digits(wrongCode + PICKUP_CODE), ready);
    expect(retry).toMatchObject({ stage: "collected", wrongCode: false });
  });

  it("clears the message as soon as the retry starts", () => {
    expect(run(digits(wrongCode + "4"), ready)).toMatchObject({ wrongCode: false, entry: "4" });
  });

  it("erases one digit at a time", () => {
    const two = run(digits("48"), ready);
    const one = orderReducer(two, { type: "erase" });
    expect(one.entry).toBe("4");
    const none = orderReducer(one, { type: "erase" });
    expect(orderReducer(none, { type: "erase" })).toBe(none);
  });

  it("ignores anything that is not one digit", () => {
    for (const digit of ["", "a", "12", " "]) {
      expect(orderReducer(ready, { type: "digit", digit })).toBe(ready);
    }
  });
});

describe("the owner's sales", () => {
  it("rise only when the order is collected, by the order total", () => {
    for (const state of [initialOrder, placed, cooking, ready]) {
      expect(salesToday(state)).toEqual(EARLIER);
    }
    expect(salesToday(collected)).toEqual({
      total: EARLIER.total + 95,
      orders: EARLIER.orders + 1,
    });
  });

  it("rise once, however often the last step repeats", () => {
    const again = run([...digits(PICKUP_CODE), { type: "ready" }, { type: "place" }], collected);
    expect(again).toBe(collected);
  });
});

it("starts again from any point", () => {
  for (const state of [run(choose), placed, cooking, ready, run(digits(wrongCode), ready), collected]) {
    expect(orderReducer(state, { type: "restart" })).toEqual(initialOrder);
  }
});

describe("autoplay", () => {
  const playFrom = (start: OrderState) => {
    let state = start;
    let ms = 0;
    for (let i = 0; i < 40; i++) {
      const step = autoplayStep(state);
      if (!step) break;
      ms += step.after;
      const next = orderReducer(state, { ...step.action, at: ms });
      expect(next).not.toBe(state);
      state = next;
    }
    return { state, ms };
  };

  it("plays a whole order in 10 to 14 seconds of steps", () => {
    const { state, ms } = playFrom(initialOrder);
    expect(state.stage).toBe("collected");
    expect(orderTotal(state)).toBe(95);
    expect(ms).toBeGreaterThan(10_000);
    expect(ms).toBeLessThan(14_000);
  });

  it("finishes from wherever the visitor left it", () => {
    const starts = [
      run([{ type: "add", id: "idli" }]),
      placed,
      cooking,
      ready,
      run(digits("9"), ready),
      run(digits(wrongCode), ready),
    ];
    for (const start of starts) expect(playFrom(start).state.stage).toBe("collected");
  });

  it("has nothing left to do once collected", () => {
    expect(autoplayStep(collected)).toBeNull();
  });
});
