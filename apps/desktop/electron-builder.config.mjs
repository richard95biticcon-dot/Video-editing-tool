// electron-builder configuration: installers for macOS, Windows and Linux.
//
//   npm run dist -w @guild/desktop            installers for the current platform, in apps/desktop/release/
//   npm run dist:mac | dist:win | dist:linux  one platform
//   npm run pack -w @guild/desktop            the unpacked app only (fast; for checking what ships)
//
// The app is three layers:
//   app.asar                the compiled shell (dist/), a few kilobytes
//   resources/server/       the server bundle (apps/server/dist/server.mjs): one file, no node_modules
//   resources/web/          the built web app (apps/web/dist)
//   resources/content/      the lesson library
// There are no native modules (SQLite is part of Electron's Node), so nothing is rebuilt per platform.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');

// The product name lives in one place (packages/shared/src/brand.ts); read it instead of repeating it.
const brand = readFileSync(join(repo, 'packages', 'shared', 'src', 'brand.ts'), 'utf8');
const field = (name) => {
  const match = new RegExp(`${name}:\\s*'([^']+)'`).exec(brand);
  if (!match) throw new Error(`Could not read BRAND.${name} from packages/shared/src/brand.ts`);
  return match[1];
};
const productName = field('name');
const legalName = field('legalName');
const supportEmail = field('supportEmail');
const slug = productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The same overrides the unpackaged app understands (src/main/paths.ts), for packaging builds made elsewhere.
const serverBundle = process.env.GUILD_DESKTOP_SERVER_BUNDLE ?? '../server/dist/server.mjs';
const webDist = process.env.GUILD_DESKTOP_WEB_DIST ?? '../web/dist';
const contentDir = process.env.GUILD_DESKTOP_CONTENT_DIR ?? '../../content';

/** Set GUILD_APP_ID to your own reverse-domain identifier before publishing; it must never change afterwards. */
const appId = process.env.GUILD_APP_ID ?? `community.${slug.replace(/-/g, '')}.desktop`;

/** @type {import('electron-builder').Configuration} */
export default {
  appId,
  productName,
  copyright: `Copyright © ${new Date().getFullYear()} ${legalName}`,
  // Publisher details for the installers (the .deb needs a maintainer with an address).
  // The website defaults to the domain of BRAND.supportEmail; set GUILD_HOMEPAGE to name another.
  extraMetadata: {
    author: { name: legalName, email: supportEmail },
    homepage: process.env.GUILD_HOMEPAGE ?? `https://${supportEmail.split('@')[1]}`,
    // Linux: lets the desktop environment tie the running window to the installed launcher.
    desktopName: `${slug}.desktop`,
  },
  artifactName: `${slug}-\${version}-\${os}-\${arch}.\${ext}`,
  directories: { output: 'release', buildResources: 'resources' },
  // Only the compiled shell goes into app.asar. No dependencies are needed at run time: everything is bundled.
  files: ['dist/**', 'package.json', '!node_modules'],
  extraResources: [
    { from: serverBundle, to: 'server/server.mjs' },
    { from: webDist, to: 'web' },
    { from: contentDir, to: 'content', filter: ['tracks.json', 'curriculum/**/*.json', 'lessons/**/*.md'] },
  ],
  asar: true,
  npmRebuild: false,
  electronLanguages: ['en-US'],
  mac: {
    category: 'public.app-category.education',
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }, { target: 'zip', arch: ['arm64', 'x64'] }],
    icon: 'resources/icon.png',
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'resources/entitlements.mac.plist',
    entitlementsInherit: 'resources/entitlements.mac.plist',
    darkModeSupport: true,
  },
  dmg: { sign: false },
  win: {
    target: [{ target: 'nsis', arch: ['x64', 'arm64'] }],
    icon: 'resources/icon.png',
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    // Uninstalling keeps the member's data (the database is in the user data folder) unless they ask otherwise.
    deleteAppDataOnUninstall: false,
  },
  linux: {
    target: [{ target: 'AppImage', arch: ['x64'] }, { target: 'deb', arch: ['x64'] }, { target: 'tar.gz', arch: ['x64'] }],
    icon: 'resources/icons',
    category: 'Education',
    executableName: slug,
    syncDesktopName: true,
    synopsis: 'Membership community and learning platform for marketers',
    maintainer: `${legalName} <${supportEmail}>`,
  },
  // Fuses: switch off the ways a packaged Electron app can be made to run other code.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true,
    enableEmbeddedAsarIntegrityValidation: true,
    grantFileProtocolExtraPrivileges: false,
  },
  publish: null,
};
