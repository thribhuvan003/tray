/**
 * Renders the film.
 *   FFMPEG_PATH=/path/to/ffmpeg node scripts/film/render.mjs
 * Options: --work <dir> frames folder   --pages 4   --poster <seconds>   --resume
 *          --sheet <file.png> --at 0,1,2 [--cols 4] [--width 640]   contact sheet only, no video
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
// sharp ships with Next.js, so resolve it from there
const sharp = createRequire(createRequire(path.join(root, 'package.json')).resolve('next'))('sharp');
const opt = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const FPS = 30;
const PAGES = Number(opt('pages', 4));
const POSTER_AT = Number(opt('poster', 0.5));
const sheet = opt('sheet');
const ffmpeg = process.env.FFMPEG_PATH;
if (!sheet && (!ffmpeg || !existsSync(ffmpeg))) {
  console.error('Set FFMPEG_PATH to an ffmpeg executable (for example the one from the ffmpeg-static package).');
  process.exit(1);
}

const width = sheet ? Number(opt('width', 640)) : 1920;
const height = Math.round((width * 9) / 16);
const browser = await chromium.launch({ channel: 'chrome' });
const open = async () => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  page.setDefaultTimeout(180_000);
  await page.goto(pathToFileURL(path.join(here, 'index.html')).href);
  await page.evaluate(() => window.filmReady);
  return page;
};
const shot = async (page, t) => {
  await page.evaluate((s) => window.seekFilm(s), t);
  return page.screenshot({ type: 'png', timeout: 180_000 });
};
/** One frame with a half-frame shutter: fast camera moves are the average of several moments. */
async function frame(page, t) {
  const speed = await page.evaluate((s) => window.filmSpeed(s), t);
  const n = Math.min(24, Math.max(1, Math.round(speed / 12)));
  if (n === 1) return sharp(await shot(page, t)).removeAlpha().png({ compressionLevel: 2 }).toBuffer();
  const sum = new Uint32Array(width * height * 3);
  for (let k = 0; k < n; k++) {
    const raw = await sharp(await shot(page, t + (k / n) * (0.5 / FPS))).removeAlpha().raw().toBuffer();
    for (let i = 0; i < sum.length; i++) sum[i] += raw[i];
  }
  const out = Buffer.alloc(sum.length);
  for (let i = 0; i < sum.length; i++) out[i] = Math.round(sum[i] / n);
  return sharp(out, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 2 }).toBuffer();
}

if (sheet) {
  const times = opt('at').split(',').map(Number);
  const cols = Number(opt('cols', 4));
  const page = await open();
  const tiles = [];
  for (const [i, t] of times.entries()) {
    tiles.push({ input: await shot(page, t), left: (i % cols) * (width + 8), top: Math.floor(i / cols) * (height + 8) });
  }
  await browser.close();
  mkdirSync(path.dirname(path.resolve(sheet)), { recursive: true });
  await sharp({ create: { width: cols * (width + 8) - 8, height: Math.ceil(times.length / cols) * (height + 8) - 8, channels: 3, background: '#fff' } }).composite(tiles).png().toFile(sheet);
  process.exit();
}

const work = path.resolve(opt('work', path.join(tmpdir(), 'tray-film-frames')));
mkdirSync(work, { recursive: true });
// --resume keeps frames from an interrupted run of the same film
const resume = process.argv.includes('--resume');
for (const old of readdirSync(work)) if (!resume && /^\d{4}\.png$/.test(old)) rmSync(path.join(work, old));
const pages = await Promise.all(Array.from({ length: PAGES }, open));
const total = Math.round((await pages[0].evaluate(() => window.FILM_DURATION)) * FPS);
let next = 0;
await Promise.all(
  pages.map(async (page) => {
    while (next < total) {
      const i = next++;
      const file = path.join(work, `${String(i).padStart(4, '0')}.png`);
      if (existsSync(file)) continue;
      writeFileSync(file, await frame(page, i / FPS));
      if (i % 100 === 0) console.log(`frame ${i} of ${total}`);
    }
  }),
);
const out = path.join(root, 'public/film');
mkdirSync(out, { recursive: true });
await sharp(await shot(pages[0], POSTER_AT)).webp({ quality: 82 }).toFile(path.join(out, 'tray-order-poster.webp'));
await browser.close();

const mp4 = path.join(out, 'tray-order.mp4');
// two passes keep the file under 5 MB whatever the scene needs
const encode = (pass, target) => spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(work, '%04d.png'),
  '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-b:v', '1450k', '-maxrate', '5M', '-bufsize', '6M', '-pass', String(pass), '-an', ...target], { stdio: 'inherit', cwd: work });
for (const r of [encode(1, ['-f', 'null', '-']), encode(2, ['-movflags', '+faststart', mp4])]) if (r.status !== 0) process.exit(r.status ?? 1);
for (const name of ['tray-order.mp4', 'tray-order-poster.webp']) console.log(name, statSync(path.join(out, name)).size, 'bytes');
