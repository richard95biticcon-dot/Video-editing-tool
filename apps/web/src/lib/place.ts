/** Whether this copy runs on the web, for every computer that can sign in, or on the computer in front of the person. Then there is no disk to reach and no window to look after. */
export const online = !/^(localhost|127\.0\.0\.1|\[::1\])?$/.test(globalThis.location?.hostname ?? '');
/** Where projects, files and keys are. */
export const HERE = online ? 'in your Cutroom' : 'on this computer';
