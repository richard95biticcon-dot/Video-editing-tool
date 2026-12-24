/** Two fingers that pinch arrive as a wheel with Control held, in small steps. A real wheel turns in steps of a hundred. */
export const isPinch = ({ ctrlKey, deltaY }: Pick<WheelEvent, 'ctrlKey' | 'deltaY'>): boolean => ctrlKey && Math.abs(deltaY) < 30;

/** Whether something is to come closer, and not to move along. */
export const bringsCloser = ({ ctrlKey, metaKey, altKey }: WheelEvent): boolean => ctrlKey || metaKey || altKey;

/** How much closer. Shift turns the wheel of some systems sideways. */
export const closerBy = (event: Pick<WheelEvent, 'ctrlKey' | 'deltaX' | 'deltaY'>): number => Math.exp(-(event.deltaY || event.deltaX) * (isPinch(event) ? 0.012 : 0.0022));
