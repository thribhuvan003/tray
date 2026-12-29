/** One sample order, from the customer's phone to the owner's sales. */

export const MENU = [
  { id: "dosa", name: "Masala dosa", price: 70 },
  { id: "coffee", name: "Filter coffee", price: 25 },
  { id: "idli", name: "Idli", price: 40 },
] as const;

export type DishId = (typeof MENU)[number]["id"];
export type Stage = "choosing" | "placed" | "cooking" | "ready" | "collected";

export const ORDER_NUMBER = 24;
export const PICKUP_CODE = "4827";
export const EARLIER = { total: 1840, orders: ORDER_NUMBER - 1 };
export const MAX_PER_DISH = 9;

/**
 * Each step puts a new control where the last one was, so the second tap of a
 * double tap would land on it. Actions this soon after a step are dropped.
 */
export const STEP_GUARD_MS = 450;

export type OrderState = {
  stage: Stage;
  cart: Readonly<Partial<Record<DishId, number>>>;
  entry: string;
  wrongCode: boolean;
  steppedAt: number | null;
};

export type OrderAction = (
  | { type: "add" | "remove"; id: DishId }
  | { type: "place" | "confirm" | "ready" | "erase" | "restart" }
  | { type: "digit"; digit: string }
) & { at?: number };

export const initialOrder: OrderState = {
  stage: "choosing",
  cart: {},
  entry: "",
  wrongCode: false,
  steppedAt: null,
};

export function orderLines(state: OrderState) {
  return MENU.flatMap((dish) => {
    const count = state.cart[dish.id] ?? 0;
    return count > 0 ? [{ ...dish, count }] : [];
  });
}

export function orderTotal(state: OrderState): number {
  return orderLines(state).reduce((sum, line) => sum + line.price * line.count, 0);
}

export function salesToday(state: OrderState) {
  if (state.stage !== "collected") return EARLIER;
  return { total: EARLIER.total + orderTotal(state), orders: EARLIER.orders + 1 };
}

export function orderReducer(state: OrderState, action: OrderAction): OrderState {
  if (action.type === "restart") return initialOrder;

  const { at } = action;
  if (at !== undefined && state.steppedAt !== null && at - state.steppedAt < STEP_GUARD_MS) {
    return state;
  }
  const step = (stage: Stage): OrderState => ({
    ...state,
    stage,
    entry: "",
    wrongCode: false,
    steppedAt: at ?? null,
  });

  switch (action.type) {
    case "add":
    case "remove": {
      if (state.stage !== "choosing") return state;
      const before = state.cart[action.id] ?? 0;
      const count = before + (action.type === "add" ? 1 : -1);
      if (count < 0 || count > MAX_PER_DISH) return state;
      return { ...state, cart: { ...state.cart, [action.id]: count } };
    }
    case "place":
      return state.stage === "choosing" && orderTotal(state) > 0 ? step("placed") : state;
    case "confirm":
      return state.stage === "placed" ? step("cooking") : state;
    case "ready":
      return state.stage === "cooking" ? step("ready") : state;
    case "digit": {
      if (state.stage !== "ready" || !/^\d$/.test(action.digit)) return state;
      const entry = state.entry + action.digit;
      if (entry === PICKUP_CODE) return step("collected");
      if (entry.length < PICKUP_CODE.length) return { ...state, entry, wrongCode: false };
      return { ...state, entry: "", wrongCode: true };
    }
    case "erase":
      if (state.stage !== "ready" || state.entry === "") return state;
      return { ...state, entry: state.entry.slice(0, -1) };
  }
}

/** What autoplay does next, and how long it lets the current step be read first. */
export function autoplayStep(state: OrderState): { action: OrderAction; after: number } | null {
  switch (state.stage) {
    case "choosing":
      if (orderTotal(state) === 0) return { action: { type: "add", id: "dosa" }, after: 1200 };
      if (orderLines(state).length === 1 && !state.cart.coffee) {
        return { action: { type: "add", id: "coffee" }, after: 900 };
      }
      return { action: { type: "place" }, after: 1300 };
    case "placed":
      return { action: { type: "confirm" }, after: 3000 };
    case "cooking":
      return { action: { type: "ready" }, after: 2100 };
    case "ready":
      if (!PICKUP_CODE.startsWith(state.entry)) return { action: { type: "erase" }, after: 500 };
      return {
        action: { type: "digit", digit: PICKUP_CODE[state.entry.length] },
        after: state.entry === "" ? 1700 : 340,
      };
    case "collected":
      return null;
  }
}
