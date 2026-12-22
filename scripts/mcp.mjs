/** Connects another assistant on this computer, such as Claude Code, with the app that is running. The assistant starts this itself. */
import { INSTALL_NODE, NODE_WANTED, loadServer, nodeIsNewEnough, packagesAreInstalled } from './lib.mjs';

// The output belongs to the protocol, so people are talked to on the other one.
function stop(message) {
  console.error(message);
  process.exit(1);
}
if (!nodeIsNewEnough()) stop(`Cutroom needs Node.js ${NODE_WANTED} or newer, and this is ${process.versions.node}. ${INSTALL_NODE}`);
if (!packagesAreInstalled()) stop('Some parts of Cutroom are not installed yet. Run "npm install" in its folder first.');

const { readConfig } = await loadServer('config.ts');
const { hostFor, serveLines } = await loadServer('outside/bridge.ts');
await serveLines(hostFor(readConfig()), process.stdin, process.stdout);
process.exit(0);
