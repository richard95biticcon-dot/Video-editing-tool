import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast, type ToastApi } from './Toast.tsx';

function setup(): ToastApi {
  let api: ToastApi | null = null;
  function Capture() {
    api = useToast();
    return null;
  }
  render(
    <ToastProvider>
      <Capture />
    </ToastProvider>,
  );
  if (!api) throw new Error('useToast did not return an api');
  return api;
}

describe('Toast', () => {
  it('requires the provider', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Orphan() {
      useToast();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow('useToast must be used inside <ToastProvider>');
    error.mockRestore();
  });

  it('shows a toast in a labelled region, as a status message', () => {
    const toast = setup();
    act(() => void toast.success('Lesson saved', 'Find it under Saved.'));
    expect(screen.getByRole('region', { name: 'Notifications' })).toBeInTheDocument();
    const item = screen.getByRole('status');
    expect(item).toHaveTextContent('Lesson saved');
    expect(item).toHaveTextContent('Find it under Saved.');
  });

  it('announces errors assertively', () => {
    const toast = setup();
    act(() => void toast.error('Could not publish'));
    expect(screen.getByRole('alert')).toHaveTextContent('Could not publish');
  });

  it('disappears by itself: after 5 seconds, or 8 for errors', () => {
    vi.useFakeTimers();
    const toast = setup();
    act(() => {
      toast.info('A new lesson is out');
      toast.error('Could not publish');
    });
    act(() => void vi.advanceTimersByTime(4999));
    expect(screen.getByText('A new lesson is out')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryByText('A new lesson is out')).not.toBeInTheDocument();
    expect(screen.getByText('Could not publish')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.queryByText('Could not publish')).not.toBeInTheDocument();
  });

  it('stays while the pointer is over it or it has focus, and for duration 0', () => {
    vi.useFakeTimers();
    const toast = setup();
    act(() => {
      toast({ title: 'Hover me' });
      toast({ title: 'Sticky', duration: 0 });
    });
    const hovered = screen.getByText('Hover me').closest('li') as HTMLElement;
    fireEvent.pointerEnter(hovered);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(screen.getByText('Hover me')).toBeInTheDocument();
    fireEvent.pointerLeave(hovered);
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.queryByText('Hover me')).not.toBeInTheDocument();
    expect(screen.getByText('Sticky')).toBeInTheDocument();
  });

  it('can be dismissed with its button or by id', () => {
    const toast = setup();
    let id = 0;
    act(() => {
      toast.success('First');
      id = toast.success('Second');
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss notification' })[0] as HTMLElement);
    expect(screen.queryByText('First')).not.toBeInTheDocument();
    act(() => toast.dismiss(id));
    expect(screen.queryByText('Second')).not.toBeInTheDocument();
  });

  it('runs its action once and closes', () => {
    const toast = setup();
    const undo = vi.fn();
    act(() => void toast({ title: 'Post deleted', action: { label: 'Undo', onClick: undo } }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Post deleted')).not.toBeInTheDocument();
  });

  it('shows at most four toasts, dropping the oldest', () => {
    const toast = setup();
    act(() => {
      for (let i = 1; i <= 6; i += 1) toast.info(`Toast ${i}`);
    });
    expect(screen.getAllByRole('status')).toHaveLength(4);
    expect(screen.queryByText('Toast 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Toast 2')).not.toBeInTheDocument();
    expect(screen.getByText('Toast 6')).toBeInTheDocument();
  });
});
