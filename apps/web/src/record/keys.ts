/** Whether a key belongs to the field, slider or list that has the focus. */
export const typing = ({ target }: KeyboardEvent): boolean =>
  target instanceof HTMLElement && (target.matches('input, textarea, [contenteditable="true"], [role="slider"], [role="combobox"]') || target.closest('[role="listbox"], [role="menu"]') !== null);

/** A key alone, pressed once. */
export const plain = (event: KeyboardEvent): boolean => !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event);
