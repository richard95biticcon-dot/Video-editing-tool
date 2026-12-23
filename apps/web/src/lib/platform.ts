/** Whether Command is the main modifier, as on Apple keyboards. */
export const mac = /Mac|iPhone|iPad/.test(navigator.platform);
/** What this computer calls the place where one looks at files. */
export const SHOW_FILE = mac ? 'Show in Finder' : /Win/.test(navigator.platform) ? 'Show in Explorer' : 'Show in its folder';
