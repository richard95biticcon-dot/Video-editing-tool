// Renders every app icon from one mark (mark.svg, next to this file) with Playwright's Chromium:
//
//   node apps/web/src/platform/tooling/generate-icons.mjs
//
//   apps/web/public      favicon.svg, favicon.ico, icon-192/512.png, icon-maskable(-192/-512).png|.svg,
//                        apple-touch-icon.png, shortcut-*.png              (PWA and browser tabs)
//   apps/desktop/resources   icon.png (1024) and icons/<size>x<size>.png       (electron-builder: macOS, Windows, Linux)
//   apps/mobile/assets   icon-only.png, icon-foreground.png, icon-background.png, splash.png, splash-dark.png
//                        (the inputs `npx @capacitor/assets generate` expects)
//   apps/mobile/android  launcher icons, splash drawables and the app label, when the Android project exists
//
// The output is committed, so builds never need a browser. Run it again only after changing mark.svg or the
// brand colour in packages/shared/src/brand.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../../..');
const webPublic = join(repo, 'apps/web/public');
const desktopResources = join(repo, 'apps/desktop/resources');
const mobileAssets = join(repo, 'apps/mobile/assets');
const androidRes = join(repo, 'apps/mobile/android/app/src/main/res');

const brandSource = readFileSync(join(repo, 'packages/shared/src/brand.ts'), 'utf8');
const BRAND_COLOR = /themeColor:\s*'(#[0-9a-fA-F]{6})'/.exec(brandSource)?.[1];
const BRAND_NAME = /name:\s*'([^']+)'/.exec(brandSource)?.[1];
if (!BRAND_COLOR || !BRAND_NAME) throw new Error('Could not read BRAND.name and BRAND.themeColor from packages/shared/src/brand.ts');

/** Canvas colours of the two themes (apps/web/src/styles/tokens.css), used behind the splash screens. */
const CANVAS_LIGHT = '#faf8f4';
const CANVAS_DARK = '#0f0e17';

/** The glyph: everything inside mark.svg's root element, drawn on a 64 x 64 grid. */
const GLYPH = readFileSync(join(here, 'mark.svg'), 'utf8')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .trim();

/** A soft top-left to bottom-right gradient around the brand colour gives large icons some depth. */
function shade(hex, amount) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mixed = channels.map((c) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount)));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
const GRADIENT = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${shade(BRAND_COLOR, 0.12)}"/><stop offset="1" stop-color="${shade(BRAND_COLOR, -0.14)}"/>
</linearGradient></defs>`;

/**
 * One square icon.
 *   radius   corner radius of the tile as a fraction of the size (0 = full bleed square)
 *   inset    transparent margin around the tile as a fraction of the size
 *   glyph    size of the glyph's 64-unit grid as a fraction of the size
 *   flat     plain brand colour instead of the gradient (small sizes stay crisp)
 *   tile     false = glyph only on a transparent background
 */
function iconSvg({ radius = 0.25, inset = 0, glyph = 1, flat = false, tile = true, background = null } = {}) {
  const size = 512;
  const tileSize = size * (1 - inset * 2);
  const glyphSize = size * glyph;
  const offset = (size - glyphSize) / 2;
  const fill = flat ? BRAND_COLOR : 'url(#bg)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
  ${flat ? '' : GRADIENT}
  ${background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : ''}
  ${tile ? `<rect x="${size * inset}" y="${size * inset}" width="${tileSize}" height="${tileSize}" rx="${tileSize * radius}" fill="${fill}"/>` : ''}
  <g transform="translate(${offset} ${offset}) scale(${glyphSize / 64})">${GLYPH}</g>
</svg>`;
}

/** A launch screen: the rounded tile centred on the theme's canvas colour. */
function splashSvg(background) {
  const size = 2732;
  const tile = 480;
  const origin = (size - tile) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
  ${GRADIENT}
  <rect width="${size}" height="${size}" fill="${background}"/>
  <rect x="${origin}" y="${origin}" width="${tile}" height="${tile}" rx="${tile * 0.25}" fill="url(#bg)"/>
  <g transform="translate(${origin} ${origin}) scale(${tile / 64})">${GLYPH}</g>
</svg>`;
}

/** Home-screen shortcut icons: a white line glyph (24-unit grid) on the brand tile. */
const SHORTCUT_GLYPHS = {
  learn:
    '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  community:
    '<path d="M4 4h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3.5V14H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M20 9.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-1v2.5L15.5 19H12"/>',
  coach:
    '<path d="M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9z"/><path d="M18.5 3v4"/><path d="M16.5 5h4"/><path d="M19 17v3"/><path d="M17.5 18.5h3"/>',
};
function shortcutSvg(name) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  ${GRADIENT}
  <rect width="96" height="96" rx="22" fill="url(#bg)"/>
  <g transform="translate(24 24) scale(2)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHORTCUT_GLYPHS[name]}</g>
</svg>`;
}

/** Packs PNG images into a .ico container (PNG-in-ICO, understood by every current browser and by Windows). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + images.length * 16;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)]);
}

function write(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`  ${file.slice(repo.length + 1)}`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function png(svg, width, height = width) {
  await page.setViewportSize({ width, height });
  const sized = svg.replace('<svg ', `<svg width="${width}" height="${height}" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">${sized}</body></html>`);
  return page.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width, height } });
}

try {
  const rounded = iconSvg();
  const fullBleed = iconSvg({ radius: 0, glyph: 0.625 });

  console.log('Web');
  // The favicon is the flat mark on its own 64-unit grid, identical to LogoMark in the UI kit.
  write(
    join(webPublic, 'favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n  <rect width="64" height="64" rx="16" fill="${BRAND_COLOR}"/>\n  ${GLYPH.replace(/\n\s*/g, '\n  ')}\n</svg>\n`,
  );
  write(join(webPublic, 'icon-maskable.svg'), `${iconSvg({ radius: 0, glyph: 0.625, flat: true })}\n`);
  const flatRounded = iconSvg({ flat: true });
  write(join(webPublic, 'favicon.ico'), ico([{ size: 16, png: await png(flatRounded, 16) }, { size: 32, png: await png(flatRounded, 32) }, { size: 48, png: await png(flatRounded, 48) }]));
  write(join(webPublic, 'icon-192.png'), await png(rounded, 192));
  write(join(webPublic, 'icon-512.png'), await png(rounded, 512));
  write(join(webPublic, 'icon-maskable-192.png'), await png(fullBleed, 192));
  write(join(webPublic, 'icon-maskable-512.png'), await png(fullBleed, 512));
  // iOS rounds the corners itself and shows black behind transparency: full bleed, opaque, slightly larger glyph.
  write(join(webPublic, 'apple-touch-icon.png'), await png(iconSvg({ radius: 0, glyph: 0.78 }), 180));
  for (const name of Object.keys(SHORTCUT_GLYPHS)) {
    write(join(webPublic, `shortcut-${name}.png`), await png(shortcutSvg(name), 192));
  }

  console.log('Desktop');
  // A small transparent margin, as macOS and Linux docks expect; electron-builder derives .icns and .ico from it.
  const desktopIcon = iconSvg({ inset: 0.08, radius: 0.235, glyph: 0.84 });
  write(join(desktopResources, 'icon.png'), await png(desktopIcon, 1024));
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
    write(join(desktopResources, 'icons', `${size}x${size}.png`), await png(size <= 48 ? flatRounded : desktopIcon, size));
  }

  console.log('Mobile');
  write(join(mobileAssets, 'icon-only.png'), await png(iconSvg({ radius: 0, glyph: 0.78 }), 1024));
  // Android adaptive icons crop to the central two thirds: keep the glyph inside it.
  write(join(mobileAssets, 'icon-foreground.png'), await png(iconSvg({ tile: false, glyph: 0.46 }), 1024));
  write(join(mobileAssets, 'icon-background.png'), await png(iconSvg({ radius: 0, glyph: 0 }), 1024));
  write(join(mobileAssets, 'splash.png'), await png(splashSvg(CANVAS_LIGHT), 2732));
  write(join(mobileAssets, 'splash-dark.png'), await png(splashSvg(CANVAS_DARK), 2732));

  if (existsSync(androidRes)) {
    console.log('Android project');
    // The adaptive icon is the white glyph on the brand colour; the launcher label is the product name.
    write(
      join(androidRes, 'values', 'ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BRAND_COLOR}</color>\n</resources>\n`,
    );
    const stringsFile = join(androidRes, 'values', 'strings.xml');
    const escaped = BRAND_NAME.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, "\\'");
    write(
      stringsFile,
      readFileSync(stringsFile, 'utf8').replace(/(<string name="(?:app_name|title_activity_main)">)[^<]*(<\/string>)/g, `$1${escaped}$2`),
    );
    const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
    const legacy = iconSvg({ inset: 0.06, radius: 0.24, glyph: 0.86 });
    const round = iconSvg({ inset: 0.04, radius: 0.5, glyph: 0.8 });
    const foreground = iconSvg({ tile: false, glyph: 0.46 });
    for (const [density, scale] of Object.entries(densities)) {
      write(join(androidRes, `mipmap-${density}`, 'ic_launcher.png'), await png(legacy, 48 * scale));
      write(join(androidRes, `mipmap-${density}`, 'ic_launcher_round.png'), await png(round, 48 * scale));
      write(join(androidRes, `mipmap-${density}`, 'ic_launcher_foreground.png'), await png(foreground, 108 * scale));
    }
    // The launch theme shows this drawable centred on the window background before the web view is ready.
    const splash = splashSvg(CANVAS_LIGHT);
    for (const [folder, [width, height]] of Object.entries({
      drawable: [480, 320],
      'drawable-port-mdpi': [320, 480],
      'drawable-port-hdpi': [480, 800],
      'drawable-port-xhdpi': [720, 1280],
      'drawable-port-xxhdpi': [960, 1600],
      'drawable-port-xxxhdpi': [1280, 1920],
      'drawable-land-mdpi': [480, 320],
      'drawable-land-hdpi': [800, 480],
      'drawable-land-xhdpi': [1280, 720],
      'drawable-land-xxhdpi': [1600, 960],
      'drawable-land-xxxhdpi': [1920, 1280],
    })) {
      // Crop the square artwork to the screen's aspect ratio around its centre.
      const side = Math.max(width, height);
      await page.setViewportSize({ width, height });
      const sized = splash.replace('<svg ', `<svg width="${side}" height="${side}" style="position:absolute;left:${(width - side) / 2}px;top:${(height - side) / 2}px" `);
      await page.setContent(`<!doctype html><html><body style="margin:0;overflow:hidden;background:${CANVAS_LIGHT}">${sized}</body></html>`);
      write(join(androidRes, folder, 'splash.png'), await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width, height } }));
    }
  }
} finally {
  await browser.close();
}
console.log('Done.');
