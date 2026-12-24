import { expect, it } from 'vitest';
import { rightClicks } from './rightClick';

/** As in a browser, where the button cannot simply be overwritten. */
class Press extends Event {
  constructor(private readonly of: { button: number; ctrlKey: boolean }) {
    super('pointerdown');
  }
  get button(): number { return this.of.button; }
  get ctrlKey(): boolean { return this.of.ctrlKey; }
}

it('takes Control and a click for the right button, and leaves every other click alone', () => {
  const page = new EventTarget();
  rightClicks(page as unknown as Window);
  const pressed = (button: number, ctrlKey: boolean): number => {
    const event = new Press({ button, ctrlKey });
    page.dispatchEvent(event);
    return event.button;
  };
  expect([pressed(0, false), pressed(0, true), pressed(1, true), pressed(2, false)]).toEqual([0, 2, 1, 2]);
});
