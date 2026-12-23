// Capacitor configuration for the iOS and Android shells (CommonJS: the Capacitor CLI loads it with require()).
//
// The shells contain the web build (www/, made by "npm run build:web" with the community's address baked in)
// and talk to that server over HTTPS with a bearer token. Their pages are served from
//   Android   https://localhost
//   iOS       capacitor://localhost
// which are exactly the origins the server always accepts from native shells (NATIVE_ORIGINS in
// apps/server/src/core/config.ts), so the server needs no extra configuration.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// The product name lives in one place (packages/shared/src/brand.ts); read it instead of repeating it.
const brand = readFileSync(join(__dirname, '..', '..', 'packages', 'shared', 'src', 'brand.ts'), 'utf8');
const appName = /name:\s*'([^']+)'/.exec(brand)?.[1];
if (!appName) throw new Error('Could not read BRAND.name from packages/shared/src/brand.ts');

/**
 * The bundle / application id. Set GUILD_APP_ID to an identifier under a domain you own BEFORE generating the
 * native projects ("npx cap add ..."); the stores never let it change afterwards.
 */
const appId = process.env.GUILD_APP_ID || `community.${appName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.app`;

/** Development only: lets an Android debug build talk to an http:// server on your network (GUILD_MOBILE_CLEARTEXT=1). */
const cleartext = process.env.GUILD_MOBILE_CLEARTEXT === '1';

/** @type {import('@capacitor/cli').CapacitorConfig} */
const config = {
  appId,
  appName,
  webDir: 'www',
  // The canvas colour of the light theme (apps/web/src/styles/tokens.css): shown while the web view starts.
  backgroundColor: '#faf8f4',
  // Native logs can contain what members type; never produce them in release builds.
  loggingBehavior: 'debug',
  zoomEnabled: false,
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    hostname: 'localhost',
    cleartext,
    // The web view never leaves the bundled app: every other link opens in the system browser.
    allowNavigation: [],
  },
  android: {
    allowMixedContent: cleartext,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    // The app draws under the status bar and the home indicator and pads itself with the safe-area insets.
    contentInset: 'never',
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    // Edge to edge on Android too: the web view honours viewport-fit=cover and exposes the insets to CSS.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DEFAULT' },
    // The web app uses fetch with bearer tokens and server-sent events; do not route them through native HTTP.
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: false },
  },
};

module.exports = config;
