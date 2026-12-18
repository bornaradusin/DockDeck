// Crops a phone screenshot (PNG) for the README: drops the status bar at the top and the
// gesture bar at the bottom, so no notification icons or clock show.
//   node tools/crop-screenshot.mjs <in.png> <out.png> [top] [bottom]
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

const [input, output, topArg = '140', bottomArg = '0'] = process.argv.slice(2);
const buf = readFileSync(input);
let at = 8;
let width = 0;
let height = 0;
let colorType = 0;
const idat = [];
while (at < buf.length) {
  const len = buf.readUInt32BE(at);
  const type = buf.toString('ascii', at + 4, at + 8);
  const data = buf.subarray(at + 8, at + 8 + len);
  if (type === 'IHDR') {
    width = data.readUInt32BE(0);
    height = data.readUInt32BE(4);
    if (data[8] !== 8 || data[12] !== 0) throw new Error('only 8-bit, non-interlaced PNGs');
    colorType = data[9];
  } else if (type === 'IDAT') idat.push(data);
  at += 12 + len;
}
const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
if (!bpp) throw new Error('only RGB or RGBA PNGs');
const raw = inflateSync(Buffer.concat(idat));
const stride = width * bpp;
const pixels = Buffer.alloc(stride * height);
for (let y = 0; y < height; y++) {
  const filter = raw[y * (stride + 1)];
  const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
  const out = pixels.subarray(y * stride, (y + 1) * stride);
  const prev = y ? pixels.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
  for (let x = 0; x < stride; x++) {
    const a = x >= bpp ? out[x - bpp] : 0;
    const b = prev[x];
    const c = x >= bpp ? prev[x - bpp] : 0;
    let v = line[x];
    if (filter === 1) v += a;
    else if (filter === 2) v += b;
    else if (filter === 3) v += (a + b) >> 1;
    else if (filter === 4) {
      const p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
    }
    out[x] = v & 0xff;
  }
}
const top = Number(topArg);
const newHeight = height - top - Number(bottomArg);
const rows = Buffer.alloc((stride + 1) * newHeight);
for (let y = 0; y < newHeight; y++) pixels.copy(rows, y * (stride + 1) + 1, (y + top) * stride, (y + top + 1) * stride);

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc = (b) => {
  let c = -1;
  for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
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
ihdr.writeUInt32BE(newHeight, 4);
ihdr[8] = 8;
ihdr[9] = colorType;
writeFileSync(
  output,
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]),
);
