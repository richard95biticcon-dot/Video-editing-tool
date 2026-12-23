/** Who draws here. Another version of the app, or another browser, can place a letter a little differently, which would show where the two meet. */
export const HAND = `${/Firefox|Chrome|Safari/.exec(navigator.userAgent)?.[0] ?? ''} ${new URL(import.meta.url).pathname}`.slice(-200);
