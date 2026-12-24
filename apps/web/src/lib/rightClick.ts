/**
 * On a Mac, Control and a click is a click with the right button. Browsers there open the menu for it and still call the
 * button the left one, so a clip would leave the selection first. From here on it has the number of the right button.
 */
export function rightClicks(target: Pick<Window, 'addEventListener'> = window): void {
  const tell = (event: Event): void => {
    const { button, ctrlKey } = event as MouseEvent;
    if (button === 0 && ctrlKey) Object.defineProperty(event, 'button', { value: 2 });
  };
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) target.addEventListener(type, tell, true);
}
