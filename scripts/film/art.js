/* Every drawing in the film. Units are world units unless a comment says otherwise. */
const QR = ["1111111011101110001111111","1000001001100100001000001","1011101011100100101011101","1011101001011110101011101","1011101000110110001011101","1000001010001010101000001","1111111010101010101111111","0000000001000010100000000","1010001101111001100100101","0010010011111101111101011","1111011010111101111111101","0011000111111001101101000","1001001001110011001000001","0101010111100101101100011","1111001001010001111001101","0000000111000001110111000","1110101011011000111110010","0000000011101000100010001","1111111011001110101010001","1000001000111010100010000","1011101000101001111110010","1011101001000011010010110","1011101011111111000111011","1000001000100001101110000","1111111010010000101001001"]; // https://trayy.vercel.app
const C = {
  peacock: '#0A4A5E', deep: '#06323F', enamel: '#F6FAF8', marigold: '#F5A800', marigoldDark: '#DE9200',
  chilli: '#C9251B', chilliDark: '#9E1A12', leaf: '#1B7045', leafDark: '#125535', ink: '#0A242D', soft: '#40585F',
  steel: '#CFE0E0', steelMid: '#9DB9BC', steelDark: '#6F9297', sky: '#CFE5E1', teal: '#6FAFB8',
  dosa: '#E2A03A', dosaDark: '#B9701E', dosaLight: '#F3C871', batter: '#F7EBCB', coffee: '#6A3A1E', foam: '#C99A6B',
  her: '#94572F', herDark: '#77421F', cook: '#7A4526', cookDark: '#5E331A',
};

function qr(x, y, size, fill = C.ink) {
  const n = QR.length;
  let d = '';
  QR.forEach((row, r) => [...row].forEach((m, c) => { if (m === '1') d += `M${c} ${r}h1.02v1.02h-1.02z`; }));
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(size / n)})">${path(d, fill)}</g>`;
}

/* ---------- Food ---------- */
const speckle = (() => {
  const r = rng(77);
  let s = '';
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.283;
    const q = Math.sqrt(r()) * 0.92;
    s += oval(Math.cos(a) * q * 100, Math.sin(a) * q * 36, 1.5 + r() * 4, 0.8 + r() * 1.6, C.dosaDark, `opacity="${f(0.25 + r() * 0.5)}"`);
  }
  return s;
})();
/** A dosa disc 200 wide. spread 0..1 draws the batter, cook 0..1 browns it. */
function dosaDisc(spread, cooked) {
  if (spread <= 0) return '';
  const R = 100 * (0.18 + 0.82 * spread);
  let spiral = '';
  for (let i = 0; i <= 150; i++) {
    const u = i / 150;
    const a = u * 5.2 * 6.283;
    if (u > spread) break;
    spiral += `${i ? 'L' : 'M'}${f(Math.cos(a) * u * 94)} ${f(Math.sin(a) * u * 34)}`;
  }
  return (
    oval(0, 0, R, R * 0.36, C.batter) +
    `<g opacity="${f(cooked)}">${oval(0, 0, R, R * 0.36, C.dosaDark)}${oval(0, -1, R * 0.95, R * 0.335, C.dosa)}${oval(-8, -3, R * 0.62, R * 0.2, C.dosaLight, 'opacity=".55"')}${speckle}</g>` +
    line(spiral, cooked > 0.5 ? C.dosaDark : '#DCC48F', 2.6, 'opacity=".6"')
  );
}
/** The far edge folds toward us over the filling. p 0..1; 1 is the long folded dosa on a plate. */
function dosaFold(p, id) {
  const disc = dosaDisc(1, 1);
  if (p <= 0) return disc;
  const fy = mix(-36, -4, p);
  const flap = mix(-1, 0.98, clamp(p * 1.05));
  return (
    `<clipPath id="${id}a"><rect x="-130" y="${f(fy)}" width="260" height="90"/></clipPath><clipPath id="${id}b"><rect x="-130" y="-90" width="260" height="${f(90 + fy)}"/></clipPath>` +
    `<g clip-path="url(#${id}a)">${disc}${oval(0, 8, 62, 13, '#E9B93A')}${oval(-24, 6, 9, 4, C.leaf)}${oval(28, 10, 8, 4, C.leaf)}</g>` +
    `<g transform="translate(0 ${f(fy)}) scale(1 ${f(-flap)}) translate(0 ${f(-fy)})"><g clip-path="url(#${id}b)">${oval(0, 0, 100, 36, C.dosaDark)}${oval(0, 2.5, 97, 34, C.dosa)}${oval(-12, -12, 66, 13, C.dosaLight, 'opacity=".55"')}${speckle}</g></g>`
  );
}
const katori = (x, y, fill) =>
  g(x, y, path('M-22 0C-20 17-14 20 0 20S20 17 22 0Z', C.steelMid) + oval(0, 0, 22, 7.5, C.enamel) + oval(0, 0.6, 18.5, 5.6, fill));
/** Filter coffee tumbler in its davara. level 0..1. Origin at the base. */
function tumbler(level) {
  return (
    path('M-36-22C-34 0-24 5 0 5S34 0 36-22Z', C.steelMid) + path('M8 4C28 3 34-6 36-22H22C20-8 16 0 8 4Z', C.steelDark) +
    oval(0, -22, 36, 9, C.enamel) + oval(0, -21, 31, 6.5, C.steelDark) +
    path('M-24-82L-18-20C-16-13 16-13 18-20L24-82Z', C.steel) + path('M8-82L6-15C12-15 17-17 18-20L24-82Z', C.steelMid) + path('M-18-76L-13-24-8-22-11-76Z', '#fff', 'opacity=".75"') +
    oval(0, -82, 25, 7, C.enamel) + oval(0, -81.4, 21.5, 5.4, C.steelDark) +
    (level > 0 ? oval(0, mix(-77, -81.6, level), mix(16, 21, level), mix(3.6, 5.2, level), C.coffee) + oval(-2, mix(-77.4, -82, level), mix(12, 17, level), mix(2.5, 3.8, level), C.foam) : '')
  );
}
const plate = () =>
  oval(0, 6, 98, 31, C.deep, 'opacity=".28"') + oval(0, 0, 98, 31, C.steelMid) + oval(0, -3, 98, 31, C.enamel) + oval(0, -2, 82, 24.5, C.steel) + line('M-78 -8C-60-22-20-27 14-26', '#fff', 3);
function steam(t, x, y, o = 1, n = 3) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const p = (t * 0.55 + i / n) % 1;
    const X = x + (i - (n - 1) / 2) * 26;
    const Y = y - p * 62;
    const w = Math.sin(t * 2.4 + i * 2) * 6;
    s += line(`M${f(X)} ${f(Y)}c${f(9 + w)}-12-${f(9 - w)}-20 0-33`, C.enamel, 6, `opacity="${f(o * 0.5 * Math.sin(p * Math.PI))}"`);
  }
  return s;
}

/* ---------- The ticket: 360 wide, hangs from its top centre ---------- */
/** o: paid 0..1 stamp, code: digits entered, boxes 0..1, matched 0..1 */
function ticket(o = {}) {
  const { paid = 0, boxes = 0, digits = [0, 0, 0, 0], matched = 0 } = o;
  let zig = 'M-180 8Q-180 0-172 0H172Q180 0 180 8V500';
  for (let i = 0; i < 12; i++) zig += `l-15 ${i % 2 ? -4 : 20}l-15 ${i % 2 ? 4 : -20}`;
  zig += 'Z';
  const row = (n, p, y) => text(n, -156, y, 44, C.ink, { w: 700 }) + text(p, 156, y, 44, C.ink, { a: 'end', w: 700 });
  let s = path(zig, C.deep, 'opacity=".25" transform="translate(5 9)"') + path(zig, C.enamel);
  s += path('M-180 8Q-180 0-172 0H172Q180 0 180 8V92H-180Z', C.marigold) + text('Guru Meals', 0, 64, 52, C.deep, { d: 1, a: 'middle' });
  s += oval(0, 14, 7, 7, C.deep);
  s += row('Masala dosa', '70', 156) + row('Filter coffee', '25', 216);
  s += line('M-152 246H152', C.soft, 3, 'stroke-dasharray="3 11"');
  s += text('₹95', 152, 336, 88, C.ink, { a: 'end', w: 800 });
  if (paid > 0) {
    s += g(-82, 304, `<rect x="-72" y="-38" width="144" height="76" rx="12" fill="none" stroke="${C.leaf}" stroke-width="7"/>` + text('Paid', 0, 20, 60, C.leaf, { a: 'middle', w: 800 }), mix(2.1, 1, paid), mix(8, -9, paid), `opacity="${f(clamp(paid * 1.6))}"`);
  }
  if (boxes > 0) {
    [4, 8, 2, 7].forEach((n, i) => {
      const b = seg(boxes, i * 0.15, 0.5 + i * 0.15, ease.out);
      const x = -117 + i * 78;
      const on = digits[i];
      s += g(x, 420, rect(-34, -44, 68, 88, on > 0.5 ? C.leaf : '#E3EDEC', 10) + `<rect x="-34" y="-44" width="68" height="88" rx="10" fill="none" stroke="${on > 0.5 ? C.leaf : C.steelDark}" stroke-width="4"/>` + (on > 0 ? text(n, 0, 26, 74, on > 0.5 ? C.enamel : C.ink, { a: 'middle', w: 800, extra: `opacity="${f(clamp(on * 2))}"` }) : ''), b * (1 + 0.14 * Math.sin(Math.PI * clamp(on))));
    });
  }
  if (matched > 0) s += g(152, 372, oval(0, 0, 46, 46, C.enamel) + oval(0, 0, 39, 39, C.leaf) + line('M-17 1L-5 14 18-13', C.enamel, 10), ease.back(clamp(matched)));
  return s;
}
const clip = (s = 1) => g(0, 0, path('M-26-22H26L20 22H-20Z', C.steelDark) + path('M-26-22H26L25-14H-25Z', C.steel) + oval(0, 0, 7, 7, C.deep), s);

/* ---------- Phones: screen 400 x 840, origin top left ---------- */
const shell = (id, body) =>
  rect(-16, -16, 432, 872, C.ink, 60) + rect(-10, -10, 420, 860, '#274852', 54) + rect(-6, -6, 412, 852, C.ink, 50) +
  `<clipPath id="${id}"><rect width="400" height="840" rx="46"/></clipPath><g clip-path="url(#${id})">${body}</g>`;
/** Hand behind and around a phone. thumb = tip position in phone units; flip mirrors the hand. */
function handBack(skin, dark, sleeve, flip = 0) {
  const s =
    limb([[440, 1900], [410, 1350], [352, 1000], [338, 800], [338, 640]], [330, 290, 214, 236, 200], skin) +
    limb([[470, 1950], [430, 1330]], [420, 380], sleeve) +
    path('M226 640C280 440 440 430 470 560C496 690 478 850 446 1000L250 1000C224 900 214 760 226 640Z', skin) +
    path('M452 540C500 680 486 850 452 1000L424 1000C462 860 470 700 436 560Z', dark, 'opacity=".5"');
  return flip ? `<g transform="translate(400 0) scale(-1 1)">${s}</g>` : s;
}
function handFront(skin, dark, tip, flip = 0) {
  let s = '';
  [[392, 0], [474, -8], [556, -6], [634, 6]].forEach(([y, dx]) => {
    s += rect(-42 + dx, y + 5, 74, 66, dark, 33, 'opacity=".45"') + rect(-46 + dx, y, 74, 66, skin, 33);
  });
  const [x, y] = tip;
  const base = [452, 830];
  const midp = [mix(base[0], x, 0.5) + 44, mix(base[1], y, 0.5) + 18];
  s += limb([base, midp, [x, y]], [140, 92, 72], dark, 'opacity=".35" transform="translate(7 12)"') + limb([base, midp, [x, y]], [140, 92, 72], skin);
  const a = (Math.atan2(y - midp[1], x - midp[0]) * 180) / Math.PI + 90;
  s += g(x, y, rect(-19, -30, 38, 40, '#E3B79A', 17), 1, a);
  return flip ? `<g transform="translate(400 0) scale(-1 1)">${s}</g>` : s;
}

/* ---------- People ---------- */
const head = (skin, dark, hair, rot = 0) => {
  const hairs = {
    short: path('M-40-8C-52-72 22-94 46-44C32-52 18-48 8-42C6-30 2-22-4-20C-12-20-12-6-16 6C-32 8-39 2-40-8Z', C.ink),
    bun: oval(-44, -36, 20, 22, C.ink) + path('M-38 6C-54-70 18-92 45-46C28-54 14-40 4-32C-8-22-12-4-18 14C-28 18-36 14-38 6Z', C.ink),
    braid: limb([[-30, -10], [-48, 34], [-42, 90], [-46, 142]], [34, 28, 24, 12], C.ink) + oval(-45, 122, 10, 6, C.chilli) + path('M-38 10C-54-70 18-92 45-46C28-54 14-40 4-32C-8-22-12-4-18 16C-28 20-36 18-38 10Z', C.ink),
    grey: path('M-40-8C-52-72 22-90 44-46C30-54 18-46 6-42C4-30 0-22-6-20C-14-20-12-6-16 6C-32 8-39 2-40-8Z', '#9FB1B3'),
    cap: path('M-39-6C-40-24-30-34-10-34C-8-20-12-6-16 6C-32 8-38 2-39-6Z', C.ink) + path('M-42-26C-44-84 34-86 42-38L74-30C76-24 70-22 42-26Z', C.peacock),
  };
  return `<g transform="rotate(${f(rot)} 0 30)">${path('M-34-30C-34-66 36-70 40-30C41-20 41-14 49-2C51 3 45 5 41 6C42 14 41 19 36 27C27 37 4 38-8 28C-26 18-34 0-34-30Z', skin)}${hairs[hair]}${oval(-9, -4, 8, 11, dark)}${oval(27, -13, 3.6, 5, C.ink)}${line('M19-26C24-30 30-30 34-27', C.ink, 4)}${line('M39 16C34 17 30 17 27 15', dark, 3.4)}</g>`;
};
/** Someone in the queue, facing right. Feet at 0,0, about 455 tall. */
function queuer({ skin, dark, top, topDark, legs, hair, kurta, bag, pose, h = 1 }, t, look = 0) {
  const sway = Math.sin(t * 1.5 + h * 40) * 1.6;
  const tap = pose === 'tap' ? Math.max(0, Math.sin(t * 9)) * 11 : 0;
  const legsD = '#0000002e';
  const shoe = (x, r) => g(x, -4, path('M-20-18H12C32-14 46-10 47 4H-20Z', C.ink), 1, -r);
  let s = oval(6, 2, 74, 9, C.deep, 'opacity=".22"');
  s += limb([[-12, -215], [-16, -110], [-18, -16]], [58, 46, 36], legs) + limb([[-12, -215], [-16, -110], [-18, -16]], [58, 46, 36], legsD) + shoe(-16, 0);
  s += limb([[8, -215], [16, -110], [18, -16]], [60, 48, 38], legs) + shoe(20, tap);
  let u = '';
  const S = [-2, -334];
  const arm = (dst, side, sleeve, dk) => {
    const E2 = elbow(S, dst, 82, 80, side);
    return limb([E2, dst], [27, 21], dk ? dark : skin) + oval(dst[0], dst[1], 14, 13, dk ? dark : skin) + limb([S, [mix(S[0], E2[0], sleeve), mix(S[1], E2[1], sleeve)]], [42, 36], dk ? topDark : top) ;
  };
  if (pose === 'watch') u += '';
  if (bag === 'pack') u += path('M-46-346C-92-346-104-300-100-236C-98-214-60-210-40-216Z', C.leaf) + path('M-96-290C-90-280-60-276-44-280V-216C-60-210-98-214-100-236Z', C.leafDark);
  if (pose === 'fold') u += arm([44, -272], 1, 0.9, true);
  u += limb([[2, -366], [6, -340]], [34, 40], dark);
  u += path(kurta ? 'M-42-338C-34-360 26-362 38-336C52-290 44-220 56-122H-54C-46-210-56-290-42-338Z' : 'M-42-338C-34-360 26-362 38-336C52-290 44-240 44-192H-44C-44-240-54-290-42-338Z', top);
  u += path(kurta ? 'M-42-338C-54-290-46-210-54-122H-22C-26-210-34-280-20-350Z' : 'M-42-338C-54-290-44-240-44-192H-20C-24-240-32-290-20-350Z', topDark, 'opacity=".55"');
  if (bag === 'sling') u += line('M-22-350L34-206', C.ink, 9) + path('M6-226H58L62-160H2Z', C.coffee) + path('M4-226H60L56-200H8Z', '#4B2712');
  if (pose === 'fold') u += arm([52, -282], 1, 0.9) ;
  if (pose === 'watch') u += arm([54, -302], 1, 0.55) + g(40, -296, rect(-7, -13, 13, 26, C.marigold, 4), 1, 20);
  if (pose === 'tap' || pose === 'hang') u += arm([8, -186], 1, 0.6);
  if (pose === 'tiffin') u += arm([14, -188], 1, 0.6) + g(16, -172, line('M-20 14C-20-10 20-10 20 14', C.steelDark, 6) + rect(-26, 12, 52, 22, C.steel, 5) + rect(-26, 36, 52, 22, C.steelMid, 5) + rect(-26, 60, 52, 22, C.steel, 5));
  if (pose === 'fan') u += arm([50, -330 + Math.sin(t * 11) * 6], 1, 0.55) + g(54, -340, rect(-6, -56, 60, 66, C.enamel, 5) + line('M4-40H42M4-24H42M4-8H30', C.steelMid, 5), 1, 14 + Math.sin(t * 11) * 14);
  u += g(6, -392, head(skin, dark, hair, look));
  return `<g transform="scale(${h})">${s}<g transform="rotate(${f(sway * 0.5)} 0 -200)">${u}</g></g>`;
}
const QUEUE = [
  { x: 2255, skin: '#7A4526', dark: '#5E331A', top: C.enamel, topDark: C.steelMid, legs: C.peacock, hair: 'grey', pose: 'tiffin', h: 0.99 },
  { x: 2075, skin: '#A9683B', dark: '#87502B', top: C.leaf, topDark: C.leafDark, legs: C.ink, hair: 'bun', kurta: 1, bag: 'sling', pose: 'hang', h: 0.93 },
  { x: 1890, skin: '#6B3B20', dark: '#522B16', top: C.teal, topDark: '#4A8791', legs: '#4B2712', hair: 'short', pose: 'watch', h: 1.04 },
  { x: 1700, skin: '#9A5F36', dark: '#7B4925', top: C.peacock, topDark: C.deep, legs: C.steelMid, hair: 'cap', bag: 'pack', pose: 'tap', h: 0.98 },
  { x: 1510, skin: '#8A5230', dark: '#6C3D20', top: C.enamel, topDark: C.steelMid, legs: C.leaf, hair: 'braid', kurta: 1, pose: 'fan', h: 0.94 },
  { x: 1325, skin: '#A9683B', dark: '#87502B', top: '#7A1F2B', topDark: '#5A131D', legs: C.ink, hair: 'short', pose: 'fold', h: 1.02 },
  { x: 1140, skin: '#7A4526', dark: '#5E331A', top: C.teal, topDark: '#4A8791', legs: C.deep, hair: 'bun', kurta: 1, bag: 'pack', pose: 'hang', h: 0.95 },
  { x: 950, skin: '#8A5230', dark: '#6C3D20', top: C.leaf, topDark: C.leafDark, legs: '#4B2712', hair: 'short', bag: 'sling', pose: 'watch', h: 1 },
];
/** The customer, seen from behind. hand: right hand target or null; turn 0..1 shows her profile. */
function her(t, { left = null, turn = 0, raise = false, bend = 1 } = {}) {
  const sway = Math.sin(t * 1.7) * 0.5;
  const legs = [-20, 20].map((x) => limb([[x, -160], [x * 1.05, -80], [x * 1.05, -14]], [48, 42, 32], C.peacock) + path(`M${x * 1.05 - 18}-10H${x * 1.05 + 18}L${x * 1.05 + 21} 2H${x * 1.05 - 21}Z`, C.coffee)).join('');
  const arm = (S, dst, side) => {
    const e = elbow(S, dst, 88, 88, side);
    return limb([e, dst], [29, 21], C.her) + oval(dst[0], dst[1], 14, 14, C.her) + limb([S, e], [46, 38], C.chilli) + limb([e, [mix(e[0], dst[0], 0.3), mix(e[1], dst[1], 0.3)]], [38, 34], C.chilli);
  };
  return (
    oval(0, 2, 80, 9, C.deep, 'opacity=".22"') + legs +
    `<g transform="rotate(${f(sway)} 0 -160)">` +
    arm([-50, -322], left || [-72, -172], bend) +
    (raise ? limb([[50, -322], [88, -302], [121, -312]], [46, 42, 38], C.chilli) : arm([50, -322], [74, -172], -1)) +
    limb([[0, -375], [0, -340]], [36, 44], C.herDark) +
    path('M-58-326C-50-352-20-352 0-352S50-352 58-326C64-280 50-230 68-116H-68C-50-230-64-280-58-326Z', C.chilli) +
    path('M-58-326C-64-280-50-230-68-116H-34C-30-220-46-270-36-348Z', C.chilliDark, 'opacity=".6"') +
    line('M42-346L-62-190', C.marigoldDark, 11) + path('M-104-200H-36C-28-150-32-122-40-112H-100C-110-126-112-160-104-200Z', C.marigold) + path('M-104-200H-36L-38-184H-105Z', C.peacock) + line('M-96-160H-42M-96-146H-42', C.peacock, 4) +
    `<g transform="translate(0 -398)">` +
    path('M34-22C40-14 41-8 48 2C48 7 44 8 40 9C40 20 34 30 20 32L0 20Z', C.her, `transform="translate(${f(-16 * (1 - turn))} 0)"`) +
    oval(-39 + turn * 24, 2, 7, 11, C.herDark) + oval(39 - turn * 40, 2, 7, 11, C.her, `opacity="${f(1 - turn)}"`) +
    path('M-40 4C-48-62-22-58 0-58S48-62 40 4C36 30 20 38 0 38S-36 30-40 4Z', C.ink) +
    line('M-22-34C-14-46 8-48 20-40', '#29505C', 4) +
    `</g>` +
    limb([[0, -374], [7, -330], [-3, -280], [5, -226]], [40, 33, 27, 12], C.ink) + line('M-12-344L12-330M-12-318L12-304M-10-292L10-280', '#29505C', 3.5) + rect(-8, -250, 20, 9, C.marigold, 4) +
    `</g>`
  );
}
/** The cook, front view, standing behind the counter. Shoulders sit at y = 545. */
function cook(t, lean, handL, handR, look, smile) {
  const x = 2990 + lean;
  const SL = [x - 58, 560];
  const SR = [x + 58, 560];
  const eL = elbow(SL, handL, 100, 104, 1);
  const eR = elbow(SR, handR, 100, 104, -1);
  const bob = Math.sin(t * 2.2) * 1.5;
  const blink = t % 3.1 < 0.12 ? 0.15 : 1;
  const body =
    path(`M${x - 74} 760C${x - 70} 660 ${x - 84} 600 ${x - 70} 556C${x - 52} 530 ${x - 28} 528 ${x} 528S${x + 52} 530 ${x + 70} 556C${x + 84} 600 ${x + 70} 660 ${x + 74} 760Z`, C.enamel) +
    path(`M${x + 24} 528C${x + 52} 530 ${x + 64} 546 ${x + 70} 556C${x + 84} 600 ${x + 70} 660 ${x + 74} 760H${x + 40}C${x + 46} 660 ${x + 50} 590 ${x + 24} 528Z`, C.steel) +
    path(`M${x - 46} 600H${x + 46}L${x + 54} 760H${x - 54}Z`, C.leaf) + line(`M${x - 44} 602C${x - 40} 570 ${x - 34} 550 ${x - 28} 530M${x + 44} 602C${x + 40} 570 ${x + 34} 550 ${x + 28} 530`, C.leaf, 9) +
    limb([[x, 505], [x, 536]], [40, 50], C.cookDark);
  const hd = g(x + look * 5, 472 + bob,
    oval(-43, 4, 8, 12, C.cookDark) + oval(43, 4, 8, 12, C.cookDark) + path('M-42-14C-42-54 42-54 42-14C44 22 28 46 0 46S-44 22-42-14Z', C.cook) +
    path('M-45-8C-52-66-20-72 4-70C40-68 52-44 45-8C40-22 36-28 30-32C8-24-20-26-32-32C-38-26-42-18-45-8Z', C.ink) +
    path('M-46-22C-30-34 30-34 46-22L45-38C30-50-30-50-45-38Z', C.chilli) +
    g(look * 7, 0, oval(-16, -2, 4, 5.4 * blink, C.ink) + oval(16, -2, 4, 5.4 * blink, C.ink) + line('M-25-15C-20-19-14-19-9-16M9-16C14-19 20-19 25-15', C.ink, 4) + line('M0 0C5 6 4 11-2 12', C.cookDark, 4) + path('M-24 22C-16 12-6 14 0 18C6 14 16 12 24 22C14 26 6 24 0 23C-6 24-14 26-24 22Z', C.ink) + line(`M-10 30C-4 ${f(31 + smile * 5)} 4 ${f(31 + smile * 5)} 10 30`, C.cookDark, 4)), 1, look * 3);
  const arm = (S, e, h) => limb([e, h], [32, 23], C.cook) + limb([S, e], [48, 41], C.enamel) + limb([e, [mix(e[0], h[0], 0.22), mix(e[1], h[1], 0.22)]], [41, 37], C.steel);
  const fist = (h) => oval(h[0], h[1], 16, 15, C.cook) + line(`M${h[0] - 6} ${h[1] - 6}l10 3M${h[0] - 7} ${h[1] + 1}l11 2`, C.cookDark, 2.4);
  return { back: body + hd, front: arm(SL, eL, handL) + arm(SR, eR, handR) + fist(handL) + fist(handR) };
}

/* ---------- The street ---------- */
const STREET = (() => {
  const r = rng(11);
  let s = rect(-400, -900, 6000, 1000, C.sky);
  // college block behind the wall
  s += rect(150, -430, 1500, 300, '#B4D3D0') + rect(110, -455, 1580, 34, '#9CC2C0');
  for (let i = 0; i < 11; i++) s += rect(215 + i * 130, -380, 70, 100, '#8FB8B8', 6);
  const tree = (x, y, k) => {
    let q = limb([[x, 60], [x + 12, y + 150], [x, y]], [70 * k, 52 * k, 40 * k], '#5B3A22');
    [[-150, 20, 130], [130, 30, 140], [0, -70, 170], [-90, 90, 110], [100, 110, 110]].forEach(([a, b, c], i) => { q += oval(x + a * k, y + b * k, c * k, c * 0.78 * k, i % 2 ? C.leafDark : C.leaf); });
    for (let i = 0; i < 26; i++) q += g(x + (r() - 0.5) * 420 * k, y + (r() - 0.45) * 250 * k, path('M0 0C10-10 26-10 34 0C26 8 10 8 0 0Z', '#3F9160'), 0.7 + r() * 0.6, r() * 180);
    return q;
  };
  s += tree(420, -330, 1.15) + tree(2020, -370, 1) + tree(3660, -400, 1.45) + tree(4300, -330, 1.1);
  // the painted compound wall
  s += rect(-400, -185, 6000, 1060, C.marigold) + rect(-400, -205, 6000, 34, C.enamel, 6) + rect(-400, -173, 6000, 12, C.marigoldDark);
  for (let i = 0; i < 90; i++) {
    const x = r() * 5600 - 300;
    const y = r() * 960 - 130;
    const w = 90 + r() * 260;
    s += line(`M${f(x)} ${f(y)}q${f(w / 2)} ${f(r() * 10 - 5)} ${f(w)} 0`, r() > 0.5 ? '#FFBB22' : '#EC9D00', 5 + r() * 12, 'opacity=".35"');
  }
  s += rect(-400, 852, 6000, 60, C.marigoldDark) + rect(-400, 852, 6000, 9, C.enamel);
  // pavement, striped kerb, road
  s += rect(-400, 908, 6000, 150, '#8FB0B0') + rect(-400, 908, 6000, 12, '#7A9C9D');
  for (let i = 0; i < 30; i++) s += line(`M${-400 + i * 200} 922L${-440 + i * 200} 1056`, '#7A9C9D', 4);
  for (let i = 0; i < 40; i++) s += rect(-400 + i * 150, 1056, 150, 56, i % 2 ? C.enamel : C.ink);
  s += rect(-400, 1112, 6000, 500, C.deep) + rect(-400, 1112, 6000, 14, '#04242E');
  return s;
})();

const FLOWER = (x, y, k, a, b) => {
  let s = '';
  for (let i = 0; i < 8; i++) s += `<path d="M0 0C-16-18-12-42 0-52C12-42 16-18 0 0Z" fill="${a}" transform="rotate(${i * 45})"/>`;
  return g(x, y, s + oval(0, 0, 13, 13, b), k);
};
const CART_BACK = (() => {
  let s = rect(2420, 270, 1200, 420, C.deep);
  for (let i = 0; i < 12; i++) s += line(`M${2440 + i * 105} 300V640`, '#0A3D4C', 3);
  s += rect(2420, 330, 1200, 9, C.steelMid, 4) + rect(2420, 337, 1200, 4, C.steelDark);
  return s;
})();
const CART_FRONT = (() => {
  let s = '';
  // counter top and edge
  s += path('M2396 646H3644L3664 724H2376Z', C.steel) + path('M2396 646H3644L3646 654H2394Z', C.steelMid) + rect(2370, 722, 1300, 30, C.enamel, 6) + rect(2370, 740, 1300, 12, C.steelMid, 6);
  return s;
})();
const CART_BODY = (() => {
  let s = '';
  // wheels
  [2620, 3420].forEach((x) => {
    s += oval(x, 940, 74, 74, C.ink) + oval(x, 940, 56, 56, C.chilli);
    for (let i = 0; i < 8; i++) s += `<path d="M0-12L50-7V7L0 12Z" fill="${C.marigold}" transform="translate(${x} 940) rotate(${i * 45})"/>`;
    s += oval(x, 940, 17, 17, C.enamel);
  });
  s += path('M2392 752H3648L3632 930H2408Z', C.peacock) + path('M2392 752H3648L3646 772H2394Z', C.deep, 'opacity=".5"');
  s += `<path d="M2424 786H3616L3606 912H2434Z" fill="none" stroke="${C.marigold}" stroke-width="7"/>`;
  s += text('Dosa', 2700, 878, 88, C.enamel, { d: 1, a: 'middle' }) + text('Coffee', 3340, 878, 88, C.enamel, { d: 1, a: 'middle' });
  s += FLOWER(3020, 850, 1, C.marigold, C.chilli) + FLOWER(2900, 850, 0.6, C.teal, C.marigold) + FLOWER(3140, 850, 0.6, C.teal, C.marigold) + FLOWER(2510, 850, 0.6, C.teal, C.marigold) + FLOWER(3540, 850, 0.6, C.teal, C.marigold);
  return s;
})();
const CART_TOP = (() => {
  let s = rect(2404, 250, 24, 480, C.marigold, 4) + rect(2404, 250, 8, 480, C.enamel) + rect(3612, 250, 24, 480, C.marigold, 4) + rect(3612, 250, 8, 480, C.enamel);
  // awning
  const n = 14;
  const w0 = 1290 / n;
  const w1 = 1400 / n;
  for (let i = 0; i < n; i++) {
    const a = 2375 + i * w0;
    const b = 2320 + i * w1;
    const c = i % 2 ? C.enamel : C.leaf;
    s += path(`M${f(a)} 170H${f(a + w0 + 0.5)}L${f(b + w1 + 0.5)} 278H${f(b)}Z`, c) + path(`M${f(b)} 278H${f(b + w1 + 0.5)}C${f(b + w1)} 316 ${f(b)} 316 ${f(b)} 278Z`, i % 2 ? C.steel : C.leafDark);
  }
  s += rect(2365, 160, 1310, 18, C.marigold, 6);
  // sign board
  s += rect(2640, 60, 20, 110, C.steelDark) + rect(3380, 60, 20, 110, C.steelDark);
  s += rect(2560, -110, 920, 256, C.marigoldDark, 22) + rect(2570, -100, 900, 236, C.peacock, 16) + `<rect x="2586" y="-84" width="868" height="204" rx="10" fill="none" stroke="${C.enamel}" stroke-width="5"/>`;
  s += FLOWER(2648, 18, 0.75, C.marigold, C.chilli) + FLOWER(3392, 18, 0.75, C.marigold, C.chilli);
  s += text('Guru Meals', 3025, 55, 106, C.deep, { d: 1, a: 'middle' }) + text('Guru Meals', 3020, 50, 106, C.enamel, { d: 1, a: 'middle' });
  return s;
})();
/** The stall's order poster on the wall, 110 x 140, origin at its centre. */
const POSTER =
  rect(-54, -68, 114, 144, C.marigoldDark, 5) + rect(-57, -72, 114, 144, C.enamel, 5) + rect(-57, -72, 114, 28, C.peacock, 5) + rect(-57, -52, 114, 8, C.peacock) +
  text('Guru Meals', 0, -51, 16.5, C.enamel, { d: 1, a: 'middle' });
const POSTER_SCAN = text('Scan to order', 0, -26, 16.5, C.ink, { a: 'middle', w: 800 }) + qr(-39, -17, 78);
const BENCH = rect(3690, 838, 350, 18, C.peacock, 6) + rect(3720, 856, 18, 144, C.deep) + rect(3992, 856, 18, 144, C.deep);
/** Someone eating on the bench, facing left or right. Origin: seat. */
function eater(t, who, phase) {
  const bite = Math.max(0, Math.sin(t * 1.9 + phase)) ** 2;
  const hand = [mix(56, 40, bite), mix(-66, -156, bite)];
  const e = elbow([4, -122], hand, 72, 72, 1);
  return (
    limb([[-6, -14], [74, -16], [78, 146]], [56, 48, 32], who.legs) + path('M58 140H92C112 146 120 150 120 162H58Z', C.ink) +
    path('M-44-124C-36-146 24-148 36-122C46-80 40-30 42 6H-44C-46-40-54-90-44-124Z', who.top) + path('M-44-124C-54-90-46-40-44 6H-20C-26-60-32-100-20-138Z', who.topDark, 'opacity=".55"') +
    limb([[2, -152], [4, -128]], [32, 38], who.dark) + g(4, -180, head(who.skin, who.dark, who.hair, bite * 7)) +
    oval(78, -34, 46, 9, C.steelMid) + oval(78, -37, 46, 9, C.enamel) + path('M46-40C60-56 96-56 112-40Z', C.dosa) +
    limb([e, hand], [26, 20], who.skin) + limb([[4, -122], e], [40, 34], who.top) + oval(hand[0], hand[1], 13, 12, who.skin)
  );
}
