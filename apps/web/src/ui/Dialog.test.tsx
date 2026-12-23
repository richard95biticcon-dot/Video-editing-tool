import { useRef, useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.tsx';
import { ConfirmDialog, Dialog, Sheet } from './Dialog.tsx';
import { ThemeScope } from './ThemeScope.tsx';

function Harness({ dismissable = true, initial = false, autofocus = false }: { dismissable?: boolean; initial?: boolean; autofocus?: boolean }) {
  const [open, setOpen] = useState(false);
  const last = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      <button type="button">Outside</button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="New post"
        description="Share something"
        dismissable={dismissable}
        initialFocusRef={initial ? last : undefined}
        footer={
          <Button ref={last} onClick={() => setOpen(false)}>
            Publish
          </Button>
        }
      >
        <input aria-label="Title" />
        <input aria-label="Body" data-autofocus={autofocus ? '' : undefined} />
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('renders nothing while closed and a labelled modal dialog when open', async () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = screen.getByRole('dialog', { name: 'New post' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Share something');
  });

  it('moves focus to the first control (not the close button) on open', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByLabelText('Title')).toHaveFocus();
  });

  it('honours data-autofocus and initialFocusRef', async () => {
    const first = render(<Harness autofocus />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByLabelText('Body')).toHaveFocus();
    first.unmount();

    render(<Harness initial />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: 'Publish' })).toHaveFocus();
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    const close = screen.getByRole('button', { name: 'Close' });
    const publish = screen.getByRole('button', { name: 'Publish' });

    // Title -> Body -> Publish -> wraps to the first focusable element (Close)
    await userEvent.tab();
    expect(screen.getByLabelText('Body')).toHaveFocus();
    await userEvent.tab();
    expect(publish).toHaveFocus();
    await userEvent.tab();
    expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(publish).toHaveFocus();
  });

  it('pulls focus back when it lands outside the dialog', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    screen.getByRole('button', { name: 'Outside' }).focus();
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
  });

  it('closes on Escape and returns focus to the element that opened it', async () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on an overlay click and on the close button', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByTestId('modal-overlay'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cannot be dismissed by Escape, the overlay or a close button when dismissable is false', async () => {
    render(<Harness dismissable={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByTestId('modal-overlay'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('locks page scroll while open and restores it afterwards, also with nested dialogs', async () => {
    function Nested() {
      const [outer, setOuter] = useState(true);
      const [inner, setInner] = useState(false);
      return (
        <Dialog open={outer} onClose={() => setOuter(false)} title="Outer">
          <button type="button" onClick={() => setInner(true)}>
            Open inner
          </button>
          <Dialog open={inner} onClose={() => setInner(false)} title="Inner">
            <button type="button">Inner control</button>
          </Dialog>
        </Dialog>
      );
    }
    document.documentElement.style.overflow = 'auto';
    render(<Nested />);
    expect(document.documentElement.style.overflow).toBe('hidden');
    await userEvent.click(screen.getByRole('button', { name: 'Open inner' }));
    expect(screen.getByRole('button', { name: 'Inner control' })).toHaveFocus();

    // Escape closes only the top dialog, and the page stays locked for the one underneath.
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Inner' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Focus went back to the control that opened the inner dialog.
    expect(screen.getByRole('button', { name: 'Open inner' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe('auto');
    document.documentElement.style.overflow = '';
  });

  it('carries the surrounding theme scope into the portal', async () => {
    render(
      <ThemeScope theme="dark">
        <Dialog open onClose={() => undefined} title="Themed" />
      </ThemeScope>,
    );
    expect(screen.getByRole('dialog').closest('[data-theme]')).toHaveAttribute('data-theme', 'dark');
  });
});

describe('Sheet', () => {
  it('behaves like a dialog: labelled, focus inside, Escape closes', async () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Filters" side="right">
        <button type="button">Apply</button>
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmDialog', () => {
  it('focuses the safe choice, waits for an async confirm and then closes', async () => {
    let finish: () => void = () => undefined;
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    render(<ConfirmDialog open onClose={onClose} title="Delete this post?" confirmLabel="Delete" tone="danger" onConfirm={onConfirm} />);

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();

    finish();
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
