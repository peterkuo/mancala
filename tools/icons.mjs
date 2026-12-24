// Generate Mancala board app icons (wooden board with stores and warm stone seeds).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, rad) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + rad, Math.min(x, rx + rw - rad));
  const cy = Math.max(ry + rad, Math.min(y, ry + rh - rad));
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      const ny = (y + 0.5) / n;
      let col = 0x38574a; // deep pine green background

      // Wooden board frame
      if (inRoundedRect(nx, ny, 0.09, 0.24, 0.82, 0.52, 0.10)) {
        col = 0xc59a6b;
        if (inRoundedRect(nx, ny, 0.11, 0.26, 0.78, 0.48, 0.085)) {
          col = 0xd4ae80;
        }
        // Left & right stores
        const leftStore = inRoundedRect(nx, ny, 0.145, 0.30, 0.10, 0.40, 0.05);
        const rightStore = inRoundedRect(nx, ny, 0.755, 0.30, 0.10, 0.40, 0.05);
        if (leftStore || rightStore) {
          col = 0x8d633c;
        }
        // 4 representative pits (2x4 simplified crisp icon layout)
        const pitXs = [0.33, 0.445, 0.555, 0.67];
        const pitYs = [0.39, 0.61];
        for (const px of pitXs) {
          for (const py of pitYs) {
            const d2 = (nx - px) ** 2 + (ny - py) ** 2;
            if (d2 < 0.044 * 0.044) {
              col = 0x8d633c;
              // Two glowing gems inside each pit
              const g1 = (nx - (px - 0.014)) ** 2 + (ny - (py - 0.010)) ** 2;
              const g2 = (nx - (px + 0.014)) ** 2 + (ny - (py + 0.010)) ** 2;
              if (g1 < 0.016 * 0.016) col = 0xf4e8d1;
              else if (g2 < 0.016 * 0.016) col = 0x5aa389;
            }
          }
        }
        // Gems inside stores
        const storeSeeds = [
          [0.195, 0.43, 0xe8b86d], [0.195, 0.51, 0xf4e8d1], [0.195, 0.58, 0x5aa389],
          [0.805, 0.42, 0xf4e8d1], [0.805, 0.50, 0x5aa389], [0.805, 0.58, 0xe8b86d]
        ];
        for (const [sx, sy, sc] of storeSeeds) {
          if ((nx - sx) ** 2 + (ny - sy) ** 2 < 0.022 * 0.022) col = sc;
        }
      }
      data.writeUIntBE(col, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
