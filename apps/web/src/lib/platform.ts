/** Whether Command is the main modifier, as on Apple keyboards. */
export const mac = /Mac|iPhone|iPad/.test(navigator.platform);
/** Chrome and what is built like it. The app plays, exports and thinks with what these can do, and was not tried in another. */
export const fitting = 'userAgentData' in navigator || /Chrom(e|ium)\//.test(navigator.userAgent);
/** What this computer calls the place where one looks at files. */
export const SHOW_FILE = mac ? 'Show in Finder' : /Win/.test(navigator.platform) ? 'Show in Explorer' : 'Show in its folder';
