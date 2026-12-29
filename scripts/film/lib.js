/* Maths and small SVG helpers. Everything is a pure function, so any frame can be drawn in any order. */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, p) => a + (b - a) * p;
const ease = {
  lin: (p) => p,
  io: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  sine: (p) => (1 - Math.cos(Math.PI * p)) / 2,
  out: (p) => 1 - (1 - p) ** 4,
  in: (p) => p ** 3,
  back: (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2,
};
/** Progress 0..1 of t between a and b. */
const seg = (t, a, b, e = ease.io) => e(clamp((t - a) / (b - a)));
/** Keyframes: [[time, value, easeIntoThisKey], ...]; values may be arrays. */
function keys(t, ks) {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t < ks[i][0]) {
      const [a, va] = ks[i - 1];
      const [b, vb, e] = ks[i];
      const p = seg(t, a, b, e || ease.io);
      return Array.isArray(va) ? va.map((v, j) => mix(v, vb[j], p)) : mix(va, vb, p);
    }
  }
  return ks[ks.length - 1][1];
}
/** A swing that starts at time a and dies away. */
const swing = (t, a, amp, hz = 1.3, decay = 2.6) =>
  t < a ? 0 : amp * Math.exp(-decay * (t - a)) * Math.sin(2 * Math.PI * hz * (t - a));
/** 0 -> 1 -> 0 press. */
const press = (t, at, w = 0.13) => Math.max(0, 1 - Math.abs(t - at) / w);

/** Seeded random, so texture never changes between frames. */
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const f = (n) => Math.round(n * 1000) / 1000;
const g = (x, y, body, s = 1, r = 0, extra = '') =>
  `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(r)}) scale(${Array.isArray(s) ? s.map(f).join(' ') : f(s)})" ${extra}>${body}</g>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const rect = (x, y, w, h, fill, r = 0, extra = '') =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${fill}" ${extra}/>`;
const oval = (cx, cy, rx, ry, fill, extra = '') =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(Math.max(0, rx))}" ry="${f(Math.max(0, ry))}" fill="${fill}" ${extra}/>`;
const text = (s, x, y, size, fill, { d = 0, a = 'start', w = 700, extra = '' } = {}) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" text-anchor="${a}" ${d ? 'class="d"' : `style="font-weight:${w}"`} ${extra}>${s}</text>`;

/** A limb: a brush stroke through points whose width changes along the way. */
function limb(pts, widths, fill, extra = '') {
  const P = [];
  const n = pts.length;
  const at = (i) => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < 10; k++) {
      const u = k / 10;
      const c = [0, 1].map((j) => {
        const [a, b, cc, d] = [at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j]];
        return 0.5 * (2 * b + (cc - a) * u + (2 * a - 5 * b + 4 * cc - d) * u * u + (3 * b - a - 3 * cc + d) * u ** 3);
      });
      P.push([...c, mix(widths[i], widths[i + 1], u) / 2]);
    }
  }
  P.push([...pts[n - 1], widths[n - 1] / 2]);
  const L = [];
  const R = [];
  P.forEach(([x, y, w], i) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / l) * w;
    const ny = ((b[0] - a[0]) / l) * w;
    L.push([x + nx, y + ny]);
    R.unshift([x - nx, y - ny]);
  });
  const w1 = P[P.length - 1][2];
  const w0 = P[0][2];
  const s = (q) => q.map((p) => p.map(f).join(' ')).join('L');
  return path(`M${s(L)}A${f(w1)} ${f(w1)} 0 0 0 ${s(R)}A${f(w0)} ${f(w0)} 0 0 0 ${L[0].map(f).join(' ')}Z`, fill, extra);
}
/** Elbow position for a two-bone arm. */
function elbow([ax, ay], [bx, by], l1, l2, side) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.5);
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const th = Math.atan2(dy, dx) + side * a;
  return [ax + Math.cos(th) * l1, ay + Math.sin(th) * l1];
}

/** van Wijk & Nuij: a camera path that pulls back while it travels. Views are {x, y, z}. */
function fly(A, B, p, rho = 1.25) {
  const w0 = 1920 / A.z;
  const w1 = 1920 / B.z;
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1) return { x: mix(A.x, B.x, p), y: mix(A.y, B.y, p), z: 1920 / (w0 * Math.exp(Math.log(w1 / w0) * p)) };
  const d1 = Math.sqrt(d2);
  const r2 = rho * rho;
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  const s = p * S;
  const c0 = Math.cosh(r0);
  const u = (w0 / (r2 * d1)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
  return { x: A.x + u * dx, y: A.y + u * dy, z: (1920 / w0) * (Math.cosh(rho * s + r0) / c0) };
}
