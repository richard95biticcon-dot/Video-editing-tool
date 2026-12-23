// Decisions the desktop build makes from its environment, as pure functions: which edition is being built,
// which community it is tied to, what the installers are called and what goes into them. build.mjs and
// electron-builder.config.mjs call these; packaging.test.mjs checks them without building anything.
//
// There are two editions, and which one a build is can only be decided here, at build time:
//
//   community (default)   A client of a hosted community: the compiled shell and nothing else. This is the
//                         installer that is handed to members. It contains no server and no lessons.
//   local                 The whole product on one computer: the server bundle, the web build and the complete
//                         lesson library ship inside the app, and whoever starts it first owns it. Built only on
//                         request (--edition=local or GUILD_DESKTOP_EDITION=local), for the owner's own use.

/** @typedef {'community' | 'local'} Edition */
/** @typedef {{ edition: Edition, serverUrl: string | null }} BuildInfo */
/** @typedef {Record<string, string | undefined>} Env */

export const EDITIONS = /** @type {const} */ (['community', 'local']);
export const BUILD_INFO_FILE = 'build-info.json';

/** Variables electron-builder reads for code signing and notarization. */
export const SIGNING_VARIABLES = [
  'CSC_LINK',
  'CSC_KEY_PASSWORD',
  'CSC_NAME',
  'CSC_INSTALLER_LINK',
  'CSC_INSTALLER_KEY_PASSWORD',
  'WIN_CSC_LINK',
  'WIN_CSC_KEY_PASSWORD',
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
];

/** A variable that is unset, empty or only spaces: CI passes an undefined secret or variable as "". */
const value = (/** @type {string | undefined} */ raw) => {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
};

/**
 * Removes variables that are set but empty. A workflow passes a secret that does not exist as an empty
 * string, and electron-builder treats "set" as "use it": an empty CSC_LINK makes the macOS build try to import
 * the project folder as a certificate. Returns the names it removed.
 * @param {Env} env
 * @param {readonly string[]} [names]
 */
export function dropEmptyEnv(env, names = SIGNING_VARIABLES) {
  const dropped = [];
  for (const name of names) {
    if (env[name] !== undefined && value(env[name]) === undefined) {
      delete env[name];
      dropped.push(name);
    }
  }
  return dropped;
}

/**
 * The edition to build: `--edition=<name>` on the command line, else GUILD_DESKTOP_EDITION, else "community".
 * The local edition is never a default and never inferred: it has to be asked for by name.
 * @param {{ env: Env, argv?: readonly string[] }} options
 * @returns {Edition}
 */
export function resolveEdition({ env, argv = [] }) {
  const flag = argv.find((argument) => argument.startsWith('--edition='));
  const requested = value(flag?.slice('--edition='.length)) ?? value(env.GUILD_DESKTOP_EDITION) ?? 'community';
  const edition = EDITIONS.find((name) => name === requested);
  if (!edition) throw new Error(`Unknown desktop edition "${requested}". Use "community" (the default) or "local".`);
  return edition;
}

/**
 * What gets compiled into the shell. GUILD_DESKTOP_SERVER_URL ties a community build to one community: the app
 * then opens it directly and offers no way to connect anywhere else.
 * @param {{ env: Env, argv?: readonly string[], normalizeServerUrl: (input: string) => { ok: true, url: string } | { ok: false, message: string } }} options
 * @returns {BuildInfo}
 */
export function resolveBuildInfo({ env, argv = [], normalizeServerUrl }) {
  const edition = resolveEdition({ env, argv });
  const address = value(env.GUILD_DESKTOP_SERVER_URL);
  if (address === undefined) return { edition, serverUrl: null };
  if (edition === 'local') {
    throw new Error('GUILD_DESKTOP_SERVER_URL ties the community edition to one community. Unset it to build the local edition.');
  }
  const normalized = normalizeServerUrl(address);
  if (!normalized.ok) throw new Error(`GUILD_DESKTOP_SERVER_URL is not usable ("${address}"): ${normalized.message}`);
  return { edition, serverUrl: normalized.url };
}

/**
 * Reads what build.mjs wrote next to the compiled shell, so the packaging can never disagree with the code it packages.
 * @param {string} json
 * @returns {BuildInfo}
 */
export function parseBuildInfo(json) {
  const parsed = JSON.parse(json);
  const edition = EDITIONS.find((name) => name === parsed?.edition);
  if (!edition) throw new Error(`${BUILD_INFO_FILE} names no known edition`);
  const serverUrl = typeof parsed.serverUrl === 'string' && parsed.serverUrl ? parsed.serverUrl : null;
  if (edition === 'local' && serverUrl) throw new Error(`${BUILD_INFO_FILE} ties the local edition to a community`);
  return { edition, serverUrl };
}

export const slugOf = (/** @type {string} */ productName) => productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * The application id: GUILD_APP_ID when it is set to something, otherwise one derived from the product name.
 * An id that operating systems would not accept fails the build instead of shipping, because the id of a
 * released app can never change.
 * @param {Env} env
 * @param {string} slug
 */
export function resolveAppId(env, slug) {
  const appId = value(env.GUILD_APP_ID) ?? `community.${slug.replace(/-/g, '')}.desktop`;
  if (!/^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/i.test(appId)) {
    throw new Error(`GUILD_APP_ID must be a reverse-domain identifier such as com.example.guild.desktop, got "${appId}".`);
  }
  return appId;
}

/**
 * The electron-builder configuration for one edition.
 * @param {{
 *   build: BuildInfo,
 *   env: Env,
 *   brand: { name: string, legalName: string, supportEmail: string },
 *   year?: number,
 * }} options
 * @returns {import('electron-builder').Configuration}
 */
export function createBuilderConfig({ build, env, brand, year = new Date().getFullYear() }) {
  const slug = slugOf(brand.name);
  const local = build.edition === 'local';

  // The same overrides the unpackaged app understands (src/main/paths.ts), for packaging builds made elsewhere.
  const serverBundle = value(env.GUILD_DESKTOP_SERVER_BUNDLE) ?? '../server/dist/server.mjs';
  const webDist = value(env.GUILD_DESKTOP_WEB_DIST) ?? '../web/dist';
  const contentDir = value(env.GUILD_DESKTOP_CONTENT_DIR) ?? '../../content';

  return {
    /** Set GUILD_APP_ID to your own reverse-domain identifier before publishing; it must never change afterwards. */
    appId: resolveAppId(env, slug),
    productName: brand.name,
    copyright: `Copyright © ${year} ${brand.legalName}`,
    // Publisher details for the installers (the .deb needs a maintainer with an address).
    // The website defaults to the domain of BRAND.supportEmail; set GUILD_HOMEPAGE to name another.
    extraMetadata: {
      author: { name: brand.legalName, email: brand.supportEmail },
      homepage: value(env.GUILD_HOMEPAGE) ?? `https://${brand.supportEmail.split('@')[1]}`,
      // Linux: lets the desktop environment tie the running window to the installed launcher.
      desktopName: `${slug}.desktop`,
    },
    // The file name says which edition it is, so the local edition is never handed out by mistake.
    artifactName: `${slug}${local ? '-local' : ''}-\${version}-\${os}-\${arch}.\${ext}`,
    directories: { output: local ? 'release/local' : 'release', buildResources: 'resources' },
    // Only the compiled shell goes into app.asar. No dependencies are needed at run time: everything is bundled.
    files: ['dist/**', 'package.json', '!node_modules'],
    // The server, the web build and the lesson library exist only in the local edition. A community build
    // carries nothing a member has not signed in for.
    extraResources: local
      ? [
          { from: serverBundle, to: 'server/server.mjs' },
          { from: webDist, to: 'web' },
          { from: contentDir, to: 'content', filter: ['tracks.json', 'curriculum/**/*.json', 'lessons/**/*.md'] },
        ]
      : [],
    asar: true,
    npmRebuild: false,
    electronLanguages: ['en-US'],
    mac: {
      category: 'public.app-category.education',
      target: [
        { target: 'dmg', arch: ['arm64', 'x64'] },
        { target: 'zip', arch: ['arm64', 'x64'] },
      ],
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
      // Uninstalling keeps the user data folder (settings, and the database of the local edition) unless asked otherwise.
      deleteAppDataOnUninstall: false,
    },
    linux: {
      target: [
        { target: 'AppImage', arch: ['x64'] },
        { target: 'deb', arch: ['x64'] },
        { target: 'tar.gz', arch: ['x64'] },
      ],
      icon: 'resources/icons',
      category: 'Education',
      executableName: slug,
      syncDesktopName: true,
      synopsis: 'Membership community and learning platform for marketers',
      maintainer: `${brand.legalName} <${brand.supportEmail}>`,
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
}

/**
 * What the local edition needs from the product build before it can be packaged; each entry is a file that must exist.
 * @param {Env} env
 */
export function localEditionInputs(env) {
  return [
    { what: 'the server bundle', path: value(env.GUILD_DESKTOP_SERVER_BUNDLE) ?? '../server/dist/server.mjs' },
    { what: 'the web build', path: `${value(env.GUILD_DESKTOP_WEB_DIST) ?? '../web/dist'}/index.html` },
    { what: 'the lesson library', path: `${value(env.GUILD_DESKTOP_CONTENT_DIR) ?? '../../content'}/tracks.json` },
  ];
}
