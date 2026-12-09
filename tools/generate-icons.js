// Generates the Dasgar.io PNG app icons with zero dependencies (pure JS rasterizer + zlib PNG encoder).
// Usage: node tools/generate-icons.js
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT_DIR = path.join(__dirname, '..', 'icons');

// ---------- PNG encoding ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Geometry helpers ----------
function hex(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToPolygonEdge(x, y, pts) {
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    d = Math.min(d, distToSegment(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
  }
  return d;
}

// ---------- Icon artwork (unit square coordinates) ----------
const BG_TOP = hex('#1e1b4b');
const BG_BOTTOM = hex('#0b1020');
const BLOB_LIGHT = hex('#6366f1');
const BLOB_DARK = hex('#312e81');
const RING = hex('#a5b4fc');
const GOLD = hex('#fbbf24');
const GOLD_EDGE = hex('#92400e');
const JEWELS = [
  { x: 0, y: -0.05, c: hex('#ef4444') },
  { x: -0.28, y: 0.08, c: hex('#38bdf8') },
  { x: 0.28, y: 0.08, c: hex('#34d399') },
];
const CROWN = [
  [-0.48, 0.25],
  [-0.56, -0.26],
  [-0.22, -0.02],
  [0, -0.44],
  [0.22, -0.02],
  [0.56, -0.26],
  [0.48, 0.25],
];

function sample(u, v, blobR) {
  // Background vertical gradient (full-bleed so it also works as a maskable icon)
  let col = lerpColor(BG_TOP, BG_BOTTOM, v);

  const cx = 0.5;
  const cy = 0.5;
  const d = Math.hypot(u - cx, v - cy);
  const ringW = blobR * 0.09;

  if (d < blobR + ringW) {
    if (d >= blobR) return RING;

    // Glossy blob body
    const g = Math.min(1, Math.hypot(u - (cx - blobR * 0.35), v - (cy - blobR * 0.35)) / (blobR * 1.6));
    col = lerpColor(BLOB_LIGHT, BLOB_DARK, g);

    // Crown in blob-local coordinates
    const lx = (u - cx) / blobR;
    const ly = (v - cy) / blobR - 0.04;
    const edgeW = 0.055;
    const inCrown = pointInPolygon(lx, ly, CROWN);
    const edgeDist = distToPolygonEdge(lx, ly, CROWN);
    if (inCrown || edgeDist < edgeW / 2) {
      col = inCrown && edgeDist >= edgeW / 2 ? GOLD : GOLD_EDGE;
      for (const j of JEWELS) {
        if (Math.hypot(lx - j.x, ly - j.y) < 0.085) col = j.c;
      }
    }
  }
  return col;
}

function renderIcon(size, blobR) {
  const SS = 4; // 4x4 supersampling for smooth anti-aliased edges
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = sample((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, blobR);
          r += c[0];
          g += c[1];
          b += c[2];
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      buf[i] = Math.round(r / n);
      buf[i + 1] = Math.round(g / n);
      buf[i + 2] = Math.round(b / n);
      buf[i + 3] = 255;
    }
  }
  return encodePNG(size, size, buf);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const targets = [
  { file: 'icon-192.png', size: 192, blobR: 0.4 },
  { file: 'icon-512.png', size: 512, blobR: 0.4 },
  { file: 'icon-maskable-512.png', size: 512, blobR: 0.3 }, // fits the 80% maskable safe zone
  { file: 'apple-touch-icon.png', size: 180, blobR: 0.38 },
];
for (const t of targets) {
  fs.writeFileSync(path.join(OUT_DIR, t.file), renderIcon(t.size, t.blobR));
  console.log(`wrote icons/${t.file}`);
}
