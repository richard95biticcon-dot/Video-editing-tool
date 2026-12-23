import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NavTabs, Tab, TabList, TabPanel, Tabs } from './Tabs.tsx';

function Example({ onValueChange }: { onValueChange?: (value: string) => void }) {
  return (
    <Tabs defaultValue="overview" onValueChange={onValueChange}>
      <TabList label="Track sections">
        <Tab value="overview">Overview</Tab>
        <Tab value="lessons">Lessons</Tab>
        <Tab value="locked" disabled>
          Locked
        </Tab>
        <Tab value="discussion">Discussion</Tab>
      </TabList>
      <TabPanel value="overview">Overview panel</TabPanel>
      <TabPanel value="lessons">Lessons panel</TabPanel>
      <TabPanel value="locked">Locked panel</TabPanel>
      <TabPanel value="discussion" keepMounted>
        Discussion panel
      </TabPanel>
    </Tabs>
  );
}

const tab = (name: string) => screen.getByRole('tab', { name });

describe('Tabs', () => {
  it('exposes the tabs pattern: tablist, selected tab and a labelled panel', () => {
    render(<Example />);
    expect(screen.getByRole('tablist', { name: 'Track sections' })).toBeInTheDocument();
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Lessons')).toHaveAttribute('aria-selected', 'false');
    const panel = screen.getByRole('tabpanel', { name: 'Overview' });
    expect(panel).toHaveTextContent('Overview panel');
    expect(tab('Overview')).toHaveAttribute('aria-controls', panel.id);
    expect(screen.queryByText('Lessons panel')).not.toBeInTheDocument();
  });

  it('keeps only the selected tab in the tab order', () => {
    render(<Example />);
    expect(tab('Overview')).toHaveAttribute('tabindex', '0');
    expect(tab('Lessons')).toHaveAttribute('tabindex', '-1');
    expect(tab('Discussion')).toHaveAttribute('tabindex', '-1');
  });

  it('selects on click', async () => {
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);
    await userEvent.click(tab('Lessons'));
    expect(tab('Lessons')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Lessons panel');
    expect(onValueChange).toHaveBeenCalledWith('lessons');
  });

  it('moves with the arrow keys, skips disabled tabs, wraps around and selects as it goes', async () => {
    render(<Example />);
    tab('Overview').focus();

    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Lessons')).toHaveFocus();
    expect(tab('Lessons')).toHaveAttribute('aria-selected', 'true');

    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Discussion')).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Discussion panel');

    await userEvent.keyboard('{ArrowRight}');
    expect(tab('Overview')).toHaveFocus();

    await userEvent.keyboard('{ArrowLeft}');
    expect(tab('Discussion')).toHaveFocus();
    expect(tab('Discussion')).toHaveAttribute('aria-selected', 'true');
  });

  it('jumps to the first and last tab with Home and End', async () => {
    render(<Example />);
    tab('Lessons').focus();
    await userEvent.keyboard('{End}');
    expect(tab('Discussion')).toHaveFocus();
    expect(tab('Discussion')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Home}');
    expect(tab('Overview')).toHaveFocus();
    expect(tab('Overview')).toHaveAttribute('aria-selected', 'true');
  });

  it('moves from the tab list into the panel with Tab', async () => {
    render(<Example />);
    tab('Overview').focus();
    await userEvent.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('keeps a keepMounted panel in the document, hidden, when it is not selected', () => {
    render(<Example />);
    const hidden = screen.getByText('Discussion panel');
    expect(hidden).not.toBeVisible();
  });

  it('can be controlled', async () => {
    function Controlled() {
      const [value, setValue] = useState('a');
      return (
        <>
          <button type="button" onClick={() => setValue('b')}>
            Jump to B
          </button>
          <Tabs value={value} onValueChange={setValue}>
            <TabList label="Letters">
              <Tab value="a">A</Tab>
              <Tab value="b">B</Tab>
            </TabList>
            <TabPanel value="a">Panel A</TabPanel>
            <TabPanel value="b">Panel B</TabPanel>
          </Tabs>
        </>
      );
    }
    render(<Controlled />);
    await userEvent.click(screen.getByRole('button', { name: 'Jump to B' }));
    expect(tab('B')).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(tab('A'));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel A');
  });
});

describe('NavTabs', () => {
  it('renders links and marks the current route', () => {
    render(
      <MemoryRouter initialEntries={['/settings/account']}>
        <NavTabs
          label="Settings sections"
          items={[
            { to: '/settings/profile', label: 'Profile' },
            { to: '/settings/account', label: 'Account' },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Profile' })).not.toHaveAttribute('aria-current');
  });
});
