export type Point = { x: number; y: number };

const FRAMES = 72;
export const STUB = { scale: 0.6, turn: 5 };

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const glide = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Paper clipped to a wire swings behind its clip as it speeds up and ahead of
 * it as it slows down. Returns the angle in degrees for each frame.
 */
function swing(xs: number[], seconds: number): number[] {
  const steps = 8;
  const dt = seconds / FRAMES / steps;
  let angle = 0;
  let speed = 0;
  return xs.map((x, i) => {
    const before = xs[Math.max(0, i - 1)];
    const after = xs[Math.min(FRAMES, i + 1)];
    const pull = i === 0 || i === FRAMES ? 0 : (after - 2 * x + before) / (dt * steps) ** 2;
    for (let s = 0; s < steps; s++) {
      speed += (pull / 330 - 44 * angle - 4.2 * speed) * dt;
      angle += speed * dt;
    }
    return (angle * 180) / Math.PI;
  });
}

function frames(place: (t: number) => { x: number; y: number; scale: number; opacity?: number; turn: (swing: number) => number }, ms: number) {
  const ts = Array.from({ length: FRAMES + 1 }, (_, i) => i / FRAMES);
  const spots = ts.map(place);
  const angles = swing(spots.map((s) => s.x), ms / 1000);
  return spots.map((s, i): Keyframe => ({
    transform: `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) translateX(-50%) rotate(${s.turn(angles[i]).toFixed(3)}deg) scale(${s.scale.toFixed(4)})`,
    opacity: s.opacity ?? 1,
  }));
}

/** Lifts off the phone, clips to the wire, runs along it and swings to rest. */
export function phoneToBoard(from: Point, to: Point) {
  const ms = 1900;
  return {
    ms,
    keyframes: frames((t) => {
      const lift = easeOut(clamp(t / 0.27));
      return {
        x: mix(from.x, to.x, glide(clamp((t - 0.15) / 0.56))),
        y: mix(from.y, to.y, lift),
        scale: mix(0.8, 1, lift),
        opacity: clamp(t / 0.07),
        turn: (angle) => angle * (1 - glide(clamp((t - 0.78) / 0.22))),
      };
    }, ms),
  };
}

/** Runs along the wire, drops from its clip and settles on the open page. */
export function boardToBook(from: Point, to: Point) {
  const ms = 1700;
  return {
    ms,
    keyframes: frames((t) => {
      const fall = clamp((t - 0.52) / 0.24);
      const drop = fall * fall;
      const rest = easeOut(clamp((t - 0.76) / 0.24));
      return {
        x: mix(from.x, to.x, glide(clamp(t / 0.62))),
        y: mix(from.y, to.y, drop),
        scale: mix(1, STUB.scale, glide(fall)),
        turn: (angle) => mix(angle, STUB.turn + 7 * (1 - rest), glide(fall)),
      };
    }, ms),
  };
}
