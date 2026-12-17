// Draws DockDeck's icons (a stack of three shipping containers on a blue tile) as PNGs, with
// nothing but Node: shapes as signed distances, so their edges come out smooth.
//   node tools/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function png(width, height, rgba) {
  const crcTable = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  const crc = (buf) => {
    let c = -1;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance to a rounded rectangle centred at (cx, cy).
const roundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const cover = (d) => Math.max(0, Math.min(1, 0.5 - d)); // distance → coverage, 1px smooth edge

/** The glyph's coverage at (x, y) in a canvas `s` wide, its size `scale` of the canvas.
 * Returns [white coverage, ridge coverage]. */
function glyph(x, y, s, scale) {
  const u = (x - s / 2) / (s * scale); // -0.5 … 0.5 across the glyph's box
  const v = (y - s / 2) / (s * scale);
  const px = s * scale; // pixels per unit
  const boxes = [
    { cx: -0.05, cy: -0.29, hw: 0.27, hh: 0.105 },
    { cx: 0.0, cy: 0.0, hw: 0.42, hh: 0.105 },
    { cx: 0.0, cy: 0.29, hw: 0.42, hh: 0.105 },
  ];
  let white = 0;
  let ridge = 0;
  for (const b of boxes) {
    const d = roundRect(u, v, b.cx, b.cy, b.hw, b.hh, 0.035) * px;
    const c = cover(d);
    if (c <= 0) continue;
    white = Math.max(white, c);
    // the container's corrugation: vertical grooves inside, away from its edge
    const inner = roundRect(u, v, b.cx, b.cy, b.hw - 0.05, b.hh - 0.035, 0.01) * px;
    if (inner < 0) {
      const period = 0.07;
      const t = (((u - b.cx + b.hw) % period) + period) % period;
      const groove = Math.abs(t - period / 2) * px - 0.012 * px;
      ridge = Math.max(ridge, cover(groove) * cover(inner));
    }
  }
  return [white, ridge];
}

function draw(size, { background, glyphScale, glyphColor = [255, 255, 255], radius = 0 }) {
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      if (background) {
        const t = (x + y) / (2 * size);
        r = 61 + (24 - 61) * t;
        g = 139 + (72 - 139) * t;
        b = 255 + (214 - 255) * t;
        a = radius ? cover(roundRect(x, y, size / 2, size / 2, size / 2, size / 2, radius)) : 1;
      }
      if (glyphScale) {
        const [w, ridge] = glyph(x + 0.5, y + 0.5, size, glyphScale);
        if (w > 0) {
          const shade = 1 - ridge * 0.16;
          const [gr, gg, gb] = glyphColor.map((c) => c * shade);
          r = r * (1 - w) + gr * w;
          g = g * (1 - w) + gg * w;
          b = b * (1 - w) + gb * w;
          a = Math.max(a, w);
        }
      }
      const i = (y * size + x) * 4;
      buf[i] = Math.round(r);
      buf[i + 1] = Math.round(g);
      buf[i + 2] = Math.round(b);
      buf[i + 3] = Math.round(a * 255);
    }
  }
  return png(size, size, buf);
}

const out = (name, data) => writeFileSync(new URL(`../assets/${name}`, import.meta.url), data);
out('icon.png', draw(1024, { background: true, glyphScale: 0.62 }));
out('android-icon-background.png', draw(512, { background: true }));
out('android-icon-foreground.png', draw(512, { glyphScale: 0.42 }));
out('android-icon-monochrome.png', draw(512, { glyphScale: 0.42 }));
out('splash-icon.png', draw(512, { background: true, glyphScale: 0.62, radius: 112 }));
out('favicon.png', draw(48, { background: true, glyphScale: 0.66, radius: 10 }));
console.log('icons written');
