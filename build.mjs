// Builds the site into dist/: copies the page, styles and script, bundles fonts, resizes photos to WebP.
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// Photo in images/ (without .jpg): the widths to make, in pixels.
const IMAGES = {
  sensor: [750],
  dashboard: [800, 1600],
  history: [800, 1600],
  'rack-laptop': [600, 1060],
  rack: [400, 700],
  'racks-wide': [400, 700],
  'prtg-config': [600, 1200],
  'prtg-tree': [600, 1200],
  'cyberops-rule': [600, 1200],
  'cyberops-blocked': [600, 1200],
};
await mkdir('dist/img', { recursive: true });
await mkdir('dist/fonts', { recursive: true });

for (const [name, widths] of Object.entries(IMAGES)) {
  const input = await readFile(`images/${name}.jpg`);
  for (const w of widths) await sharp(input).resize({ width: w }).webp({ quality: 80 }).toFile(`dist/img/${name}-${w}.webp`);
  if (name === 'dashboard') await sharp(input).resize(1200, 630, { position: 'top' }).jpeg({ quality: 82 }).toFile('dist/img/share.jpg');
}
const F = 'node_modules/@fontsource';
await copyFile('style.css', 'dist/style.css');
await copyFile('script.js', 'dist/script.js');
await copyFile(`${F}-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2`, 'dist/fonts/instrument-sans.woff2');
await copyFile(`${F}/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2`, 'dist/fonts/plex-mono.woff2');
// The live address is only known at build time; link previews need a full URL.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const html = await readFile('index.html', 'utf8');
await writeFile('dist/index.html', html.replaceAll('{{SITE}}', host ? `https://${host}` : ''));
