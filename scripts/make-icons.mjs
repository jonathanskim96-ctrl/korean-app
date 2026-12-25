// Draws the app icons (the syllable 한) from simple shapes. Run: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const BLUE = [0x1f, 0x5f, 0x8b];
const WHITE = [0xff, 0xff, 0xff];

// Stroke centre lines in a 1 by 1 box.
const HALF = 0.0425;
const LINES = [
  [0.24, 0.08, 0.42, 0.08], [0.10, 0.22, 0.56, 0.22], // the top of ㅎ
  [0.76, 0.08, 0.76, 0.66], [0.76, 0.36, 0.92, 0.36], // ㅏ
  [0.20, 0.72, 0.20, 0.91], [0.20, 0.91, 0.84, 0.91], // ㄴ
];
const RING = { x: 0.33, y: 0.44, r: 0.115 };

function toLine(x, y, [ax, ay, bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Distance from the edge of the letter. Negative is inside. */
const letter = (x, y) => Math.min(
  Math.abs(Math.hypot(x - RING.x, y - RING.y) - RING.r),
  ...LINES.map((l) => toLine(x, y, l))) - HALF;

/** Distance from the edge of a rounded square filling the whole image. */
function tile(x, y, size) {
  const r = size * 0.2;
  const qx = Math.abs(x - size / 2) - size / 2 + r, qy = Math.abs(y - size / 2) - size / 2 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

const coverage = (distance) => Math.max(0, Math.min(1, 0.5 - distance)); // distance in pixels

/** A maskable icon is full-bleed, with a smaller letter that stays inside the middle 80% circle. */
function png(size, maskable) {
  const scale = size * (maskable ? 0.54 : 0.66);
  const raw = Buffer.alloc(size * (size * 4 + 1)); // each row starts with filter type 0
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = px + 0.5, y = py + 0.5;
      const ink = coverage(letter((x - size / 2) / scale + 0.51, (y - size / 2) / scale + 0.5) * scale);
      const alpha = maskable ? 1 : coverage(tile(x, y, size));
      const at = py * (size * 4 + 1) + 1 + px * 4;
      for (let c = 0; c < 3; c++) raw[at + c] = Math.round(BLUE[c] + (WHITE[c] - BLUE[c]) * ink);
      raw[at + 3] = Math.round(alpha * 255);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const dir = new URL('../public/icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('icon-192.png', dir), png(192, false));
writeFileSync(new URL('icon-512.png', dir), png(512, false));
writeFileSync(new URL('icon-maskable-512.png', dir), png(512, true));
