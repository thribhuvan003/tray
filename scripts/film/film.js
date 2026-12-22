/* One order, one continuous camera. window.seekFilm(seconds) draws any moment on its own. */
window.FILM_DURATION = 25;

/* ---------- Camera ---------- */
const WIDE = { x: 2420, y: 330, z: 0.58 };
const PHONE = { x: 560, y: 545, s: 0.095 }; // her phone, centre
const RAIL = 341;
const VIEWS = {
  her: { x: 580, y: 590, z: 3.5 },
  menu: { x: 581, y: 545, z: 13 },
  paid: { x: 2561, y: 389, z: 9 },
  cook: { x: 2860, y: 528, z: 2.75 },
  ready: { x: 3130, y: 528, z: 2.75 },
  code: { x: 3200, y: 389, z: 9 },
  hand: { x: 3220, y: 560, z: 2.4 },
  sales: { x: 3500, y: 428, z: 6.4 },
};
const MOVES = [
  [1.9, 3.2, VIEWS.her],
  [3.7, 4.5, VIEWS.menu],
  [7.1, 8.8, VIEWS.paid],
  [11.5, 12.2, VIEWS.cook],
  [13.9, 14.6, VIEWS.ready],
  [15.4, 16.1, VIEWS.code],
  [18.2, 18.9, VIEWS.hand],
  [20.0, 20.8, VIEWS.sales],
  [22.0, 23.2, WIDE],
];
const glide = (p) => p * p * p * (p * (p * 6 - 15) + 10);
function camera(t) {
  let v = WIDE;
  for (const [a, b, to] of MOVES) {
    if (t >= b) v = to;
    else {
      if (t > a) v = fly(v, to, glide((t - a) / (b - a)));
      break;
    }
  }
  // a breath of drift so holds are never frozen
  return { x: v.x + (5 * Math.sin(t * 0.8)) / v.z, y: v.y + (3 * Math.sin(t * 0.62 + 1)) / v.z, z: v.z * (1 + 0.006 * Math.sin(t * 0.7)) };
}
const toScreen = (c, p) => ({ x: 960 + (p.x - c.x) * c.z, y: 540 + (p.y - c.y) * c.z, s: p.s * c.z, r: p.r || 0 });
const blend = (a, b, p) => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), s: Math.exp(mix(Math.log(a.s), Math.log(b.s), p)), r: mix(a.r, b.r, p) });
/** How far the picture moves per frame, in pixels. render.mjs uses it for motion blur. */
window.filmSpeed = (t) => {
  const a = camera(t);
  const b = camera(t + 1 / 30);
  const handMoves = [[8.85, 9.25], [11.45, 11.85], [15.75, 16.1], [18.2, 18.55]].some(([p, q]) => t > p && t < q) ? 90 : 0;
  return handMoves + Math.hypot((b.x - a.x) * a.z, (b.y - a.y) * a.z) + 700 * Math.abs(Math.log(b.z / a.z));
};

/* ---------- Words painted onto surfaces, stroke by stroke ---------- */
function painted(id, lines, x, y, size, lead, fill, t, start, each = 0.22) {
  return lines
    .map((s, i) => {
      const p = seg(t, start + i * each * 0.75, start + i * each * 0.75 + each * 1.7, ease.sine);
      if (p <= 0) return '';
      const w = size * s.length * 0.68 * p + size * 0.1;
      const Y = y + i * lead;
      if (p >= 1) return text(s, x, Y, size, fill, { d: 1 });
      return `<clipPath id="${id}${i}"><path d="M${f(x - size * 0.2)} ${f(Y - size)}H${f(x + w)}l${f(size * 0.12)} ${f(size * 0.3)}l${f(-size * 0.2)} ${f(size * 0.35)}l${f(size * 0.1)} ${f(size * 0.35)}l${f(-size * 0.2)} ${f(size * 0.35)}H${f(x - size * 0.2)}Z"/></clipPath><g clip-path="url(#${id}${i})">${text(s, x, Y, size, fill, { d: 1 })}</g>`;
    })
    .join('');
}

const fade = (o, body) => (o <= 0 ? '' : o >= 1 ? body : `<g opacity="${f(o)}">${body}</g>`);

/* ---------- Her phone while ordering ---------- */
const TAP = { dosa: 5.0, coffee: 5.6, pay: 6.45 };
function orderScreen(t) {
  // viewfinder on the poster
  const snap = seg(t, 3.75, 4.1, ease.out);
  const q = mix(1.12, 1, snap);
  let s = rect(0, 0, 400, 840, C.marigold) + g(200, 420, rect(-170, -250, 340, 460, C.enamel, 14) + rect(-170, -250, 340, 80, C.peacock, 14) + text('Guru Meals', 0, -193, 50, C.enamel, { d: 1, a: 'middle' }) + qr(-125, -85, 250) + text('Scan to order', 0, -112, 46, C.ink, { a: 'middle', w: 800 }), q);
  const b = mix(168, 146, snap);
  const k = `M${-b} ${-b + 54}V${-b}H${-b + 54}M${b - 54} ${-b}H${b}V${-b + 54}M${b} ${b - 54}V${b}H${b - 54}M${-b + 54} ${b}H${-b}V${b - 54}`;
  s += g(200, 460, line(k, C.enamel, 24) + line(k, snap > 0.6 ? C.leaf : C.ink, 14));
  // menu slides up over it
  const up = seg(t, 4.25, 4.65, ease.out);
  if (up <= 0) return s;
  let m = rect(0, 0, 400, 900, C.enamel) + rect(0, 0, 400, 128, C.peacock) + text('Guru Meals', 26, 88, 58, C.enamel, { d: 1 });
  const row = (y, art, name, price, at) => {
    const on = seg(t, at, at + 0.18, ease.back);
    const pr = 1 - 0.12 * press(t, at);
    let r = oval(82, y + 100, 66, 66, C.steel) + oval(82, y + 100, 56, 56, C.enamel) + art(82, y + 100);
    r += text(name, 158, y + 62, 41, C.ink, { w: 700 }) + text(price, 158, y + 144, 54, C.ink, { w: 800 });
    const added = t >= at;
    r += g(318, y + 126, rect(-54, -37, 108, 74, added ? C.leaf : C.enamel, 20) + `<rect x="-54" y="-37" width="108" height="74" rx="20" fill="none" stroke="${added ? C.leaf : C.peacock}" stroke-width="5"/>` + (added ? g(0, 0, line('M-20 1L-6 15 22-14', C.enamel, 11), Math.max(0.01, on)) : text('Add', 0, 15, 43, C.peacock, { a: 'middle', w: 800 })), pr);
    return r;
  };
  m += row(150, (x, y) => g(x, y - 4, dosaFold(1, 'mi'), [0.56, 0.95], -16), 'Masala dosa', '₹70', TAP.dosa);
  m += line('M28 366H372', C.steel, 4);
  m += row(376, (x, y) => g(x, y + 42, tumbler(1), 1.02), 'Filter coffee', '₹25', TAP.coffee);
  const bar = seg(t, TAP.dosa + 0.05, TAP.dosa + 0.4, ease.out);
  const total = t < TAP.coffee ? '70' : '95';
  const bump = 1 + 0.06 * press(t, TAP.coffee + 0.08, 0.14) - 0.06 * press(t, TAP.pay, 0.15);
  m += g(200, mix(960, 716, bar), rect(-176, -66, 352, 132, C.chilli, 26) + text(`Pay ₹${total}`, 0, 22, 72, C.enamel, { a: 'middle', w: 800 }), bump);
  // after paying: sent
  const sent = seg(t, TAP.pay + 0.14, TAP.pay + 0.5, ease.out);
  if (sent > 0) {
    m += rect(0, mix(840, 0, sent), 400, 860, C.leaf);
    m += g(200, mix(840, 0, sent) + 330, line('M-62 4L-18 50 68-44', C.enamel, 26) + text('Order', 0, 176, 86, C.enamel, { d: 1, a: 'middle' }) + text('sent', 0, 264, 86, C.enamel, { d: 1, a: 'middle' }));
  }
  return s + g(0, mix(840, 0, up), m);
}
const thumbAt = (t) =>
  keys(t, [
    [4.5, [408, 640]], [TAP.dosa - 0.02, [334, 292], ease.io], [TAP.dosa + 0.12, [334, 292]], [TAP.dosa + 0.36, [402, 440], ease.io],
    [TAP.coffee - 0.02, [334, 518], ease.io], [TAP.coffee + 0.12, [334, 518]], [TAP.coffee + 0.42, [416, 610], ease.io],
    [TAP.pay - 0.22, [400, 640]], [TAP.pay, [318, 734], ease.io], [TAP.pay + 0.1, [318, 734]], [TAP.pay + 0.45, [424, 640], ease.io],
  ]);
const held = (x, y, s, r, id, screen, skin, dark, sleeve, tip, flip = 0) =>
  g(x, y, `<g transform="translate(-200 -420)">${handBack(skin, dark, sleeve, flip)}${shell(id, screen)}${handFront(skin, dark, tip, flip)}</g>`, s, r);

/* ---------- The staff member's own UPI app ---------- */
function upiScreen(t) {
  const pop = seg(t, 9.3, 9.7, ease.back);
  let s = rect(0, 0, 400, 840, '#E3EDEC') + rect(0, 0, 400, 128, C.ink) + text('UPI app', 200, 84, 52, C.enamel, { a: 'middle', w: 700 });
  s += rect(24, 164, 352, 480, '#FFFFFF', 24);
  if (pop > 0) {
    s += g(200, 268, oval(0, 0, 66, 66, C.leaf) + line('M-29 2L-9 23 31-20', C.enamel, 14), Math.max(0.01, pop));
    s += text('₹95', 200, 460, 136, C.ink, { a: 'middle', w: 800, extra: `opacity="${f(clamp(pop))}"` }) + text('received', 200, 540, 62, C.leaf, { a: 'middle', w: 700, extra: `opacity="${f(clamp(pop))}"` });
  }
  const older = mix(-40, 0, seg(t, 9.3, 9.6, ease.out));
  s += g(0, older, rect(24, 676, 352, 110, '#FFFFFF', 24) + rect(52, 708, 46, 46, C.steel, 23) + rect(118, 722, 140, 18, C.steel, 9) + rect(290, 722, 58, 18, C.steel, 9));
  return s;
}

/* ---------- Her phone at pickup ---------- */
const MATCH = [16.95, 17.12, 17.29, 17.46];
function codeScreen(t) {
  let s = rect(0, 0, 400, 840, C.enamel) + rect(0, 0, 400, 330, C.leaf) + text('Your', 200, 136, 96, C.enamel, { d: 1, a: 'middle' }) + text('lunch is', 200, 206, 66, C.enamel, { d: 1, a: 'middle' }) + text('ready', 200, 282, 84, C.enamel, { d: 1, a: 'middle' });
  s += text('Pickup code', 200, 440, 58, C.ink, { a: 'middle', w: 700 });
  [4, 8, 2, 7].forEach((n, i) => {
    const p = seg(t, 16.0 + i * 0.09, 16.35 + i * 0.09, ease.back);
    if (p <= 0) return;
    const m = press(t, MATCH[i], 0.16);
    const on = t >= MATCH[i];
    s += g(59 + i * 94, 552, rect(-43, -66, 86, 132, on ? C.leaf : C.marigold, 14) + text(n, 0, 38, 108, on ? C.enamel : C.deep, { a: 'middle', w: 800 }), Math.max(0.01, p) * (1 + 0.12 * m));
  });
  return s + rect(120, 720, 160, 12, C.steel, 6);
}

/* ---------- The owner's tablet: 560 x 400 around its centre ---------- */
const TAB = { x: 3500, y: 440, s: 0.3 };
function tablet(t) {
  const roll = seg(t, 21.05, 21.6, ease.io);
  const land = press(t, 21.12, 0.16);
  let s = rect(-296, -216, 592, 432, C.ink, 36) + rect(-272, -192, 544, 384, C.enamel, 16);
  s += path('M-272-176Q-272-192-256-192H256Q272-192 272-176V-104H-272Z', C.peacock) + text('Guru Meals', -246, -128, 48, C.enamel, { d: 1 }) + text('Sample stall', 246, -132, 36, C.enamel, { a: 'end', w: 600 });
  s += text('Today’s sales', -246, -42, 52, C.ink, { w: 700 });
  // rolling digits: 1,840 becomes 1,935
  const digit = (from, to, x) => {
    const steps = (to - from + 10) % 10;
    const v = from + steps * roll;
    const lo = Math.floor(v + 1e-6);
    const fr = v - lo;
    return `<g clip-path="url(#roll)">${text(lo % 10, x, 104 - fr * 150, 150, C.leaf, { a: 'middle', w: 800 })}${fr > 0.001 ? text((lo + 1) % 10, x, 254 - fr * 150, 150, C.leaf, { a: 'middle', w: 800 }) : ''}</g>`;
  };
  s += '<clipPath id="roll"><rect x="0" y="-16" width="520" height="138"/></clipPath>';
  s += g(-246, 0, g(0, 0, text('₹', 0, 104, 150, C.leaf, { w: 800 }) + digit(1, 1, 124) + text(',', 164, 104, 150, C.leaf, { w: 800 }) + digit(8, 9, 236) + digit(4, 3, 322) + digit(0, 5, 408)), 1);
  const row = seg(t, 21.15, 21.5, ease.out);
  s += `<g opacity="${f(row)}">${rect(-250, 132, 500, 46, '#D5E8DC', 10)}${text('Dosa, coffee', -236, 168, 38, C.ink, { w: 700 })}${text('₹95', 236, 168, 40, C.leafDark, { a: 'end', w: 800 })}</g>`;
  return g(TAB.x, TAB.y + land * 1.4, s, TAB.s);
}

/* ---------- The ticket's journey ---------- */
const RISE = 6.75;
function heroTicket(t, c) {
  if (t < RISE || t > 21.2) return null;
  const top = PHONE.y - 420 * PHONE.s;
  // printed out of the top of the phone, a dip, then away
  const out = keys(t, [[RISE, 2], [7.05, -31, ease.out], [7.25, -27, ease.sine], [7.6, -54, ease.in]]);
  const inPhone = { x: PHONE.x, y: top + out, s: PHONE.s * 0.98, r: keys(t, [[7.05, 0], [7.25, 2.5], [7.6, -7]]) };
  const x = keys(t, [[11.55, 2560], [12.2, 2830, ease.io], [13.95, 2830], [14.6, 3130, ease.io]]);
  const vx = (keys(t + 0.02, [[11.55, 2560], [12.2, 2830, ease.io], [13.95, 2830], [14.6, 3130, ease.io]]) - x) / 0.02;
  const onRail = { x, y: RAIL, s: 1 / 6, r: vx * 0.022 + swing(t, 8.85, -9) + swing(t, 12.12, 8) + swing(t, 14.52, 8) + swing(t, 10.62, 1.6, 3, 7) };
  const slot = { x: TAB.x, y: keys(t, [[20.72, 268], [21.12, 388, ease.in]]), s: 0.2, r: 0 };
  const flight = { x: 960 + 40 * Math.sin(t * 5), y: 330 + 26 * Math.sin(t * 7), s: 1.02, r: -9 + 7 * Math.sin(t * 6.5) };
  const A = toScreen(c, inPhone);
  const B = toScreen(c, onRail);
  if (t < 9) return blend(blend(A, flight, seg(t, 7.3, 7.95, ease.io)), B, seg(t, 8.35, 8.85, ease.io));
  if (t < 19.95) return B;
  const D = toScreen(c, slot);
  const hop = { x: 900, y: -40, s: 1, r: -8 };
  return blend(blend(B, hop, seg(t, 19.95, 20.4)), D, seg(t, 20.35, 20.75));
}
function ticketState(t) {
  return {
    paid: seg(t, 10.42, 10.6, ease.in),
    boxes: seg(t, 16.35, 16.85, ease.lin),
    digits: MATCH.map((m) => seg(t, m, m + 0.16, ease.lin)),
    matched: seg(t, 17.65, 17.95, ease.lin),
  };
}

/* ---------- Cooking ---------- */
const TAWA = [2806, 684];
const PLATE = [3104, 686];
function kitchen(t) {
  const [tx, ty] = TAWA;
  const lean = keys(t, [[11.2, -76], [13.85, -76], [14.55, 66, ease.io], [15.4, 66], [15.95, -20, ease.io], [18.1, -20], [18.75, 50, ease.io], [19.4, 90], [20, 60]]);
  const spread = seg(t, 11.85, 12.5, ease.sine);
  const cooked = seg(t, 12.45, 13.05, ease.sine);
  const fold = seg(t, 13.1, 13.58);
  const lift = seg(t, 13.8, 14.5, ease.io);
  const tray = keys(t, [[18.95, 0], [19.55, 112, ease.io]]);
  const dosa = [mix(tx, PLATE[0] + tray, lift), mix(ty - 4, PLATE[1] - 9, lift) - 88 * Math.sin(Math.PI * lift)];
  const a = spread * 5.2 * 6.283;
  let tip = [tx + Math.cos(a) * spread * 88, ty - 6 + Math.sin(a) * spread * 32];
  if (t > 12.5) tip = keys(t, [[12.5, [tx + 88, ty - 6]], [12.75, [tx + 34, ty - 40]], [13.1, [tx + 14, ty - 32]], [13.55, [tx + 24, ty + 20]], [13.8, [tx + 14, ty + 20]]]);
  if (t > 13.8) tip = [dosa[0] + 14, dosa[1] + 24];
  if (t > 14.5) tip = keys(t, [[14.5, tip], [14.85, [3010, 640]]]);
  if (t > 18.6) tip = [3010, 640];
  let L = [tip[0] + 40, tip[1] - 66];
  if (t > 14.5) L = keys(t, [[14.5, [dosa[0] + 54, dosa[1] - 62]], [14.9, [3010, 668]], [18.5, [3010, 668]], [18.9, [PLATE[0] - 92, 676]]]);
  if (t > 18.9) L = [PLATE[0] - 92 + tray * 0.8, 676];
  const pour = seg(t, 14.45, 14.75) * (1 - seg(t, 15.2, 15.45));
  const cup = [PLATE[0] + 128 + tray, PLATE[1] + 8];
  let R = [2990 + lean + 100, 668];
  R = [mix(R[0], 3236, pour), mix(R[1], 556, pour)];
  if (t > 18.6) R = [mix(R[0], cup[0] - 28, seg(t, 18.6, 18.95)), mix(R[1], 640, seg(t, 18.6, 18.95))];
  if (t > 21) {
    L = [2990, 668];
    R = [3124, 668];
  }
  const who = cook(t, lean, L, R, keys(t, [[13.8, -1], [14.4, 0.6], [15.3, 0.6], [16, 1]]), t > 14.4 ? 1 : 0.3);

  let s = who.back + CART_FRONT;
  const gone = t > 21; // she has carried the tray to the bench
  // stove and tawa
  s += oval(tx, ty + 14, 150, 46, C.deep, 'opacity=".35"') + rect(tx - 92, ty + 6, 184, 26, C.soft, 10) + path(`M${tx + 128} ${ty - 6}L${tx + 196} ${ty - 22}L${tx + 199} ${ty - 10}L${tx + 130} ${ty + 8}Z`, '#5B3A22');
  s += oval(tx, ty + 6, 138, 47, '#04161D') + oval(tx, ty, 138, 47, '#23363C') + oval(tx, ty, 126, 41, '#142429');
  if (t > 11.3) s += steam(t, tx, ty - 26, seg(t, 12.3, 12.8) * (1 - lift));
  // steel tray with plate, bowls and coffee
  const px = PLATE[0] + tray;
  if (!gone) s += rect(px - 122, 652, 300, 76, C.deep, 20, 'opacity=".25"') + rect(px - 122, 644, 300, 76, C.steelMid, 22) + rect(px - 114, 647, 284, 64, '#B7CED0', 18);
  if (!gone) s += g(px, PLATE[1] - 6, plate());
  const served = lift > 0.85;
  const dosaArt = spread > 0 && !gone ? g(dosa[0], dosa[1], cooked >= 1 ? dosaFold(fold, 'df') : dosaDisc(spread, cooked), mix(1.12, 0.84, lift), -14 * Math.sin(Math.PI * lift)) : '';
  if (served) s += dosaArt;
  if (!gone) s += katori(px - 58, 682, '#8FB35A') + katori(px - 16, 692, '#C96A24');
  if (!served) s += dosaArt;
  const fill = seg(t, 14.72, 15.2, ease.lin);
  if (!gone) s += g(cup[0], cup[1], tumbler(fill), 0.98);
  if (pour > 0.95) s += line(`M${cup[0] + 2} 580C${cup[0] - 2} 590 ${cup[0] - 1} 598 ${cup[0]} ${606}`, C.coffee, 9);
  const hot = seg(t, 15, 15.4) * (1 - seg(t, 20.05, 20.45));
  if (hot > 0) s += steam(t, cup[0], 596, hot, 2) + steam(t + 0.4, px + 10, 650, hot * 0.8, 2);
  s += who.front;
  // tools
  if (t < 12.6) s += line(`M${f(L[0])} ${f(L[1])}L${f(tip[0])} ${f(tip[1])}`, C.steelMid, 7) + oval(tip[0], tip[1], 21, 9, C.steel);
  else if (t < 14.95) s += line(`M${f(L[0])} ${f(L[1])}L${f(tip[0] + 6)} ${f(tip[1] - 6)}`, C.steelMid, 7) + path(`M${f(tip[0] + 14)} ${f(tip[1] - 12)}L${f(tip[0] + 20)} ${f(tip[1] + 2)}L${f(tip[0] - 26)} ${f(tip[1] + 9)}L${f(tip[0] - 22)} ${f(tip[1] - 4)}Z`, C.steel);
  if (pour > 0) s += g(R[0] + 6, R[1] - 4, path('M-26-34H26L22 34H-22Z', C.steel) + path('M8-34H26L22 34H10Z', C.steelMid) + oval(0, -34, 26, 7, C.enamel) + oval(0, -34, 21, 5, C.coffee), 0.9, -112 * seg(t, 14.6, 14.78) * (1 - seg(t, 15.18, 15.35)));
  return s;
}

/* ---------- Putting the world together ---------- */
window.seekFilm = (time) => {
  const t = clamp(time, 0, window.FILM_DURATION);
  const c = camera(t);
  const half = 960 / c.z + 260;
  const sees = (x, pad = 0) => Math.abs(x - c.x) < half + pad;
  const T = heroTicket(t, c);
  const ticketX = T ? c.x + (T.x - 960) / c.z : -9999;
  const ticketArt = T ? g(T.x, T.y, ticket(ticketState(t)) + (t < 19.95 && t > 8.8 ? clip(1) : ''), T.s, T.r) : '';
  const cam = `translate(960 540) scale(${c.z.toFixed(5)}) translate(${(-c.x).toFixed(4)} ${(-c.y).toFixed(4)})`;
  const W = (s) => `<g transform="${cam}">${s}</g>`;
  const after = t > 12; // the queue has gone by the time we see the street again

  let s = STREET;
  if (!after) s += text('Short break.', 850, 110, 212, C.deep, { d: 1 }) + text('Long queue.', 850, 345, 212, C.deep, { d: 1 });
  else {
    s += painted('e1', ['Tray'], 834, 135, 400, 0, C.deep, t, 22.15, 0.4);
    s += painted('e2', ['Lunch without', 'the queue.'], 846, 385, 162, 160, C.deep, t, 22.4, 0.34);
    if (t > 22.75) s += `<g opacity="${f(seg(t, 22.8, 23.3))}">${text('trayy.vercel.app', 846, 700, 116, C.deep, { w: 800 })}${text('Used at 2+ colleges', 846, 816, 98, C.deep, { w: 700 })}</g>`;
  }

  // the customer at the back of the queue
  if (!after && sees(500)) {
    s += g(534, 545, POSTER + `<g opacity="${f(1 - 0.86 * seg(t, 3.9, 4.6) * (1 - seg(t, 7.2, 7.9)))}">${POSTER_SCAN}</g>`);
    s += fade(1 - seg(t, 7.1, 7.5), painted('b', ['Order from', 'the back of', 'the queue.'], 597, 521, 9.1, 10.6, C.deep, t, 4.45, 0.24));
    s += g(462, 1000, her(t, { raise: true, turn: 1 - seg(t, 2.4, 3.0) }));
  }
  const back = W(s);
  let mid = '';
  if (!after && sees(500)) {
    const up = keys(t, [[2.5, 78], [3.25, -3, ease.io], [3.5, 0, ease.sine]]);
    mid = `<g transform="rotate(${f(up)} 583 686)">${held(PHONE.x, PHONE.y, PHONE.s, 0, 'ps', orderScreen(t), C.her, C.herDark, C.chilli, thumbAt(t))}</g>`;
  }

  s = '';
  if (sees(3000, 700)) {
    s += CART_BACK;
    if (t > 8 && t < 12) s += fade(1 - seg(t, 11.5, 11.8), painted('d', ['Staff check', 'their own', 'UPI app.'], 2461, 372, 10.6, 13.4, C.enamel, t, 8.6, 0.24));
    if (t > 15 && t < 19) s += fade(1 - seg(t, 18.2, 18.5), painted('c', ['Show the', 'code, take', 'your lunch.'], 3238, 377, 10.2, 13, C.enamel, t, 15.8, 0.24));
    if (t > 11.6 && t < 14.6) s += fade(1 - seg(t, 13.9, 14.3), painted('s1', ['Cooking'], 2786 - 256, 410, 56, 0, C.marigold, t, 11.75, 0.25));
    if (t > 14.2 && t < 15.9) s += fade(1 - seg(t, 15.45, 15.75), painted('s2', ['Ready'], 3180, 410, 56, 0, C.marigold, t, 14.4, 0.22));
  }
  const cartBack = W(s);
  const tab = sees(TAB.x) ? tablet(t) : '';

  s = '';
  if (t > 8.4 && t < 12.2) {
    const y = keys(t, [[8.8, 130], [9.25, -3, ease.io], [9.45, 0, ease.sine], [11.4, 0], [11.9, 330, ease.in]]);
    s += held(2637, 389 + y, 0.1, 0, 'us', upiScreen(t), C.cook, C.cookDark, C.enamel, [440, 560], 1);
  }
  if (sees(3000, 700)) s += kitchen(t);
  if (sees(3000, 700)) s += CART_BODY + CART_TOP;
  // she walks up as it is ready
  const hx = keys(t, [[14.5, 4150], [15.7, 3410, ease.out], [20.5, 3410]]);
  if (t > 14.5 && t < 21) {
    const step = t < 15.7 ? Math.abs(Math.sin(t * 9)) * 7 : 0;
    const reach = seg(t, 18.75, 19.3);
    s += g(hx, 1000 - step, her(t, { turn: 0, bend: 1 - 2 * reach, left: [mix(-72, -128, reach), mix(-172, -318, reach)] }));
  }
  if (t > 15.6 && t < 18.8) {
    const y = keys(t, [[15.7, 150], [16.1, -2.5, ease.io], [16.3, 0, ease.sine], [18.15, 0], [18.6, 260, ease.in]]);
    s += held(3203, 389 + y, 0.1, 0, 'cs', codeScreen(t), C.her, C.herDark, C.chilli, [430, 610]);
  }
  // people: the queue before, lunch after
  if (!after) {
    for (const q of QUEUE) if (sees(q.x)) s += g(q.x, 1000, queuer(q, t, T && t < 9 ? -17 * Math.exp(-(((q.x - ticketX) / 420) ** 2)) : 0));
  } else if (t > 21.5) {
    s += BENCH;
    s += g(3760, 838, eater(t, { skin: C.her, dark: C.herDark, top: C.chilli, topDark: C.chilliDark, legs: C.peacock, hair: 'bun' }, 0));
    s += g(3925, 838, eater(t, { skin: '#6B3B20', dark: '#522B16', top: C.teal, topDark: '#4A8791', legs: '#4B2712', hair: 'short' }, 2.2));
  }
  const front = W(s);

  let out;
  if (t < 7.45) out = back + ticketArt + W(mid) + cartBack + W(tab) + front;
  else if (t < 9) out = back + W(mid) + cartBack + W(tab) + front + ticketArt;
  else if (t < 20.2) out = back + cartBack + W(tab) + front + ticketArt;
  else out = back + cartBack + ticketArt + W(tab) + front;
  document.getElementById('film').innerHTML = out;
};
window.filmReady = Promise.all(
  ['400 40px Shrikhand', '500 40px Mukta', '600 40px Mukta', '700 40px Mukta', '800 40px Mukta'].map((s) => document.fonts.load(s, 'Tray ₹95')),
).then((all) => {
  if (all.some((x) => !x.length)) throw new Error('A film font did not load');
  window.seekFilm(Number(new URLSearchParams(location.search).get('t')) || 0);
  return true;
});
