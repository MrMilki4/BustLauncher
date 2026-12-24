/**
 * Generates build/icon.svg, build/icon.png, build/icon.ico and public/favicon.svg.
 * Run: npm run icon
 */
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Pixel-art "B" on a 7x9 grid, Minecraft-block style.
const pattern = [
  'XXXXXX.',
  'X.....X',
  'X.....X',
  'X.....X',
  'XXXXXX.',
  'X.....X',
  'X.....X',
  'X.....X',
  'XXXXXX.',
];

const cell = 16;
const gap = 1.5;
const cols = 7;
const rows = pattern.length;
const x0 = (256 - cols * cell) / 2;
const y0 = (256 - rows * cell) / 2;

let blocks = '';
pattern.forEach((row, r) => {
  [...row].forEach((ch, c) => {
    if (ch !== 'X') return;
    const x = x0 + c * cell;
    const y = y0 + r * cell;
    blocks += `<rect x="${x}" y="${y}" width="${cell - gap}" height="${cell - gap}" rx="2" fill="white"/>`;
    blocks += `<rect x="${x}" y="${y + cell - gap - 3}" width="${cell - gap}" height="3" rx="1" fill="rgba(0,0,0,0.12)"/>`;
  });
});

const svg = `<svg width="256" height="256" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="256" y2="256" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E94560"/>
      <stop offset="100%" stop-color="#FF6B6B"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="52" fill="url(#bg)"/>
  <rect x="8" y="8" width="240" height="240" rx="46" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2"/>
  ${blocks}
</svg>
`;

fs.writeFileSync(path.join(root, 'build', 'icon.svg'), svg);
fs.writeFileSync(path.join(root, 'public', 'favicon.svg'), svg);

const png256 = await sharp(Buffer.from(svg)).resize(256, 256).png().toBuffer();
fs.writeFileSync(path.join(root, 'build', 'icon.png'), png256);

const sizes = [16, 24, 32, 48, 64, 128, 256];
const buffers = await Promise.all(sizes.map((s) => sharp(Buffer.from(svg)).resize(s, s).png().toBuffer()));
const ico = await pngToIco(buffers);
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico);

console.log('Icon generated: build/icon.svg, build/icon.png, build/icon.ico, public/favicon.svg');