import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api.ts';
import { Avatar, avatarColor } from './Avatar.tsx';
import { Button, IconButton } from './Button.tsx';
import { ErrorState } from './ErrorState.tsx';
import { Field } from './Field.tsx';
import { Input, Select } from './Input.tsx';
import { Markdown } from './Markdown.tsx';
import { pageRange } from './Pagination.tsx';
import { ProgressBar } from './Progress.tsx';
import { SegmentedControl } from './SegmentedControl.tsx';
import { formatDuration, formatRelativeTime, formatShortRelativeTime, initialsOf, pluralize } from './format.ts';
import { Heart } from 'lucide-react';

describe('Button', () => {
  it('is a button by default, a router link with `to` and a safe external link with `href`', () => {
    render(
      <MemoryRouter>
        <Button>Save</Button>
        <Button to="/learn">Library</Button>
        <Button href="https://example.com">Docs</Button>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/learn');
    const external = screen.getByRole('link', { name: 'Docs' });
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('blocks clicks and reports busy while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('IconButton takes its accessible name from the label', () => {
    render(<IconButton icon={Heart} label="Like" />);
    expect(screen.getByRole('button', { name: 'Like' })).toBeInTheDocument();
  });
});

describe('Field', () => {
  it('connects the label, the hint and the error to the control', () => {
    const { rerender } = render(
      <Field label="Email" hint="We never share it." required>
        <Input type="email" />
      </Field>,
    );
    const input = screen.getByLabelText(/Email/);
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('We never share it.');
    expect(input).not.toHaveAttribute('aria-invalid');

    rerender(
      <Field label="Email" hint="We never share it." error="Enter your email address" required>
        <Input type="email" />
      </Field>,
    );
    expect(screen.getByLabelText(/Email/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Email/)).toHaveAccessibleDescription('Enter your email address');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email address');
  });

  it('labels a Select and renders its options and placeholder', () => {
    render(
      <Field label="Stage">
        <Select defaultValue="" placeholder="Choose a stage" options={[{ value: 'idea', label: 'Idea' }]} />
      </Field>,
    );
    expect(screen.getByRole('combobox', { name: 'Stage' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Choose a stage' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'Idea' })).toBeInTheDocument();
  });
});

describe('SegmentedControl', () => {
  it('is a radio group that moves its selection with the arrow keys', async () => {
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        label="Billing period"
        value="monthly"
        onValueChange={onValueChange}
        options={[
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly' },
        ]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Billing period' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Monthly' })).toBeChecked();
    screen.getByRole('radio', { name: 'Monthly' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onValueChange).toHaveBeenCalledWith('yearly');
  });
});

describe('Avatar', () => {
  it('falls back to initials on a colour that depends only on the seed', () => {
    render(<Avatar name="Ada Lovelace" seed="u_1" />);
    const avatar = screen.getByRole('img', { name: 'Ada Lovelace' });
    expect(avatar).toHaveTextContent('AL');
    expect(avatarColor('u_1')).toBe(avatarColor('u_1'));
    expect(avatarColor('u_1')).toMatch(/^hsl\(\d+ 52% \d+%\)$/);
    expect(new Set(['u_1', 'u_2', 'u_3', 'u_4', 'u_5', 'u_6', 'u_7', 'u_8'].map(avatarColor)).size).toBeGreaterThan(2);
  });
});

describe('Avatar pictures', () => {
  it('are requested without a referrer, so the host of the picture never learns which page showed it', () => {
    const { container } = render(<Avatar name="Ada Lovelace" src="https://pictures.example/ada.png" />);
    const image = container.querySelector('img');
    expect(image).toHaveAttribute('src', 'https://pictures.example/ada.png');
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
  });
});

describe('ProgressBar', () => {
  it('exposes its value to assistive technology and clamps it', () => {
    render(<ProgressBar value={7} max={5} label="Lessons this week" valueText="5 of 5" />);
    const bar = screen.getByRole('progressbar', { name: 'Lessons this week' });
    expect(bar).toHaveAttribute('aria-valuenow', '5');
    expect(bar).toHaveAttribute('aria-valuemax', '5');
    expect(bar).toHaveAttribute('aria-valuetext', '5 of 5');
  });
});

describe('ErrorState', () => {
  it('describes the failure and retries', async () => {
    const onRetry = vi.fn();
    render(<ErrorState error={new ApiError('network', 'You are offline. Check your connection and try again.')} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('You appear to be offline');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('turns an upgrade_required error into the upgrade prompt', () => {
    render(
      <MemoryRouter>
        <ErrorState error={new ApiError('upgrade_required', 'This needs the pro plan', { status: 402, details: { requiredTier: 'pro' } })} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
  });
});

describe('Markdown', () => {
  it('renders GitHub-flavoured Markdown without raw HTML', async () => {
    const source = ['# Title', '', 'Some **bold** text.', '', '<script>alert(1)</script>', '', '<img src=x onerror=alert(1)>', '', '| A | B |', '| - | - |', '| 1 | 2 |'].join('\n');
    const { container } = render(
      <MemoryRouter>
        <Markdown>{source}</Markdown>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).not.toContain('alert(1)');
  });

  it('lets a table of up to three columns wrap inside a phone, and gives wider tables room to scroll', async () => {
    const two = ['| Test | Question |', '| - | - |', '| Specific | Could a stranger repeat it back? |'].join('\n');
    const three = ['| A | B | C |', '| - | - | - |', '| 1 | 2 | 3 |'].join('\n');
    const four = ['| A | B | C | D |', '| - | - | - | - |', '| 1 | 2 | 3 | 4 |'].join('\n');
    const six = ['| A | B | C | D | E | F |', '| - | - | - | - | - | - |', '| 1 | 2 | 3 | 4 | 5 | 6 |'].join('\n');
    render(
      <MemoryRouter>
        <Markdown>{[two, 'Between.', three, 'Between.', four, 'Between.', six].join('\n\n')}</Markdown>
      </MemoryRouter>,
    );
    const tables = await screen.findAllByRole('table');
    expect(tables.map((table) => table.style.minWidth)).toEqual(['', '', '30rem', '45rem']);
  });

  it('opens external links safely, keeps in-app links in the router and drops dangerous URLs', async () => {
    render(
      <MemoryRouter>
        <Markdown>{'[out](https://example.com/page) [in](/learn/offers) [bad](javascript:alert(1))'}</Markdown>
      </MemoryRouter>,
    );
    const out = await screen.findByRole('link', { name: /out/ });
    expect(out).toHaveAttribute('target', '_blank');
    expect(out).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(screen.getByRole('link', { name: 'in' })).toHaveAttribute('href', '/learn/offers');
    expect(screen.getByRole('link', { name: 'in' })).not.toHaveAttribute('target');
    expect(screen.queryByRole('link', { name: 'bad' })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('never loads a picture from another server: it becomes a link the reader may follow', async () => {
    const source = [
      '![a tracking pixel](https://their-server.example/p.png?post=123)',
      '![](//their-server.example/q.png)',
      '![our own chart](/media/chart.png)',
      `![same origin](${window.location.origin}/media/full.png)`,
    ].join('\n\n');
    const { container } = render(
      <MemoryRouter>
        <Markdown>{source}</Markdown>
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: /Image: a tracking pixel/ });
    expect(link).toHaveAttribute('href', 'https://their-server.example/p.png?post=123');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(screen.getByRole('link', { name: /^Image\s*\(opens in a new tab\)$/ })).toHaveAttribute('href', '//their-server.example/q.png');
    // Only the pictures the app hosts itself are requested.
    const loaded = [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'));
    expect(loaded).toEqual(['/media/chart.png', `${window.location.origin}/media/full.png`]);
    expect(container.innerHTML).not.toMatch(/<img[^>]+their-server/);
  });

  it('gives code blocks a copy button that copies the code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<Markdown>{'```ts\nconst a = 1;\n```'}</Markdown>);
    const copy = await screen.findByRole('button', { name: 'Copy' });
    await userEvent.click(copy);
    expect(writeText).toHaveBeenCalledWith('const a = 1;');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });
});

describe('formatters', () => {
  it('formats relative time in both styles', () => {
    const now = Date.parse('2026-03-10T12:00:00Z');
    expect(formatRelativeTime(now - 10_000, now)).toBe('just now');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(formatRelativeTime(now - 26 * 3_600_000, now)).toBe('yesterday');
    expect(formatRelativeTime(now + 3 * 86_400_000, now)).toBe('in 3 days');
    expect(formatShortRelativeTime(now - 5 * 60_000, now)).toBe('5m');
    expect(formatShortRelativeTime(now - 3 * 3_600_000, now)).toBe('3h');
    expect(formatShortRelativeTime(now - 2 * 86_400_000, now)).toBe('2d');
    expect(formatRelativeTime('not a date', now)).toBe('');
  });

  it('formats durations, counts and initials', () => {
    expect(formatDuration(8)).toBe('8 min');
    expect(formatDuration(95)).toBe('1 hr 35 min');
    expect(formatDuration(120)).toBe('2 hr');
    expect(pluralize(1, 'lesson')).toBe('1 lesson');
    expect(pluralize(2, 'reply', 'replies')).toBe('2 replies');
    expect(initialsOf('Ada Lovelace')).toBe('AL');
    expect(initialsOf('  ada ')).toBe('A');
    expect(initialsOf('')).toBe('?');
  });

  it('builds a compact page range', () => {
    expect(pageRange(1, 1)).toEqual([1]);
    expect(pageRange(1, 5)).toEqual([1, 2, 'gap-end', 5]);
    expect(pageRange(5, 20)).toEqual([1, 'gap-start', 4, 5, 6, 'gap-end', 20]);
    expect(pageRange(20, 20)).toEqual([1, 'gap-start', 19, 20]);
  });
});
