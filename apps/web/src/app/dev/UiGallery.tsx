import { createContext, use, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Bell,
  Bookmark,
  CalendarDays,
  Ellipsis,
  Flame,
  Heart,
  Inbox,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '@/lib/api.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Alert,
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  CopyButton,
  CountBadge,
  Dialog,
  Divider,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Kbd,
  LoadMore,
  Logo,
  LogoMark,
  Markdown,
  NavTabs,
  PageHeader,
  PageLoader,
  Pagination,
  PasswordInput,
  ProgressBar,
  ProgressRing,
  Prose,
  RadioGroup,
  RelativeTime,
  Section,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Spinner,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
  Textarea,
  ThemeScope,
  Tooltip,
  UpgradePrompt,
  cn,
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortRelativeTime,
  pluralize,
  useToast,
  type Tone,
} from '@/ui';

/**
 * /dev/ui — every component of the design system, rendered in both themes.
 * Development builds only (or a build made with VITE_ENABLE_UI_GALLERY=true).
 * `?view=light` or `?view=dark` shows a single theme.
 */

type View = 'both' | 'light' | 'dark';
const ViewContext = createContext<View>('both');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const OPENED_AT = Date.now();

const PEOPLE = [
  { id: 'u_ada', name: 'Ada Lovelace' },
  { id: 'u_grace', name: 'Grace Hopper' },
  { id: 'u_katherine', name: 'Katherine Johnson' },
  { id: 'u_alan', name: 'Alan Turing' },
  { id: 'u_margaret', name: 'Margaret Hamilton' },
  { id: 'u_tim', name: 'Tim Berners-Lee' },
] as const;

const TONES: Tone[] = ['neutral', 'brand', 'accent', 'success', 'warning', 'danger', 'info', 'gold'];

// ---------------------------------------------------------------------------
// Gallery scaffolding
// ---------------------------------------------------------------------------

function GallerySection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-32 border-t border-line pt-10 first:border-t-0 first:pt-0">
      <h2 id={`${id}-title`} className="text-title">
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-body text-muted">{description}</p>
      <div className="mt-8 flex flex-col gap-8">{children}</div>
    </section>
  );
}

/** One demo, rendered once per visible theme. Each copy keeps its own state. */
function Specimen({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  const view = use(ViewContext);
  const themes = view === 'both' ? (['light', 'dark'] as const) : ([view] as const);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-subheading">{title}</h3>
        {note ? <p className="text-caption text-muted">{note}</p> : null}
      </div>
      <div className={cn('grid gap-3', view === 'both' && 'xl:grid-cols-2')}>
        {themes.map((theme) => (
          <ThemeScope key={theme} theme={theme} className="min-w-0 rounded-xl border border-line p-4 sm:p-6" data-testid={`specimen-${theme}`}>
            <p className="mb-4 text-eyebrow text-faint">{theme}</p>
            <div className={className}>{children}</div>
          </ThemeScope>
        ))}
      </div>
    </div>
  );
}

const ROW = 'flex flex-wrap items-center gap-3';
const STACK = 'flex flex-col gap-5';

// ---------------------------------------------------------------------------
// Foundations
// ---------------------------------------------------------------------------

const COLOR_GROUPS: ReadonlyArray<{ label: string; tokens: ReadonlyArray<string> }> = [
  { label: 'Surfaces', tokens: ['canvas', 'wash', 'surface', 'raised', 'sunken', 'inverse'] },
  { label: 'Text and lines', tokens: ['fg', 'muted', 'faint', 'line', 'line-strong'] },
  { label: 'Brand', tokens: ['brand', 'brand-hover', 'brand-active', 'brand-soft', 'brand-text'] },
  { label: 'Accent', tokens: ['accent', 'accent-hover', 'accent-soft', 'accent-text'] },
  { label: 'Status', tokens: ['success', 'success-soft', 'warning', 'warning-soft', 'danger', 'danger-soft', 'info', 'info-soft', 'gold', 'gold-soft'] },
  { label: 'Data', tokens: ['viz-1', 'viz-2', 'viz-3', 'viz-4', 'viz-5', 'viz-6'] },
];

function Swatches() {
  return (
    <div className={STACK}>
      {COLOR_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-2 text-caption font-semibold text-muted">{group.label}</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {group.tokens.map((token) => (
              <li key={token} className="min-w-0">
                <span className="block h-12 rounded-md border border-line" style={{ backgroundColor: `var(--${token})` }} />
                <code className="mt-1 block truncate font-mono text-[0.6875rem] text-muted">{token}</code>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const TYPE_STYLES: ReadonlyArray<{ utility: string; sample: string }> = [
  { utility: 'text-display', sample: 'Marketing is a craft' },
  { utility: 'text-title', sample: 'A page title sets the scene' },
  { utility: 'text-heading', sample: 'Card and section headings' },
  { utility: 'text-subheading', sample: 'Sub-headings and list titles' },
  { utility: 'text-body', sample: 'Body copy is set in Instrument Sans at a comfortable measure for reading on any screen.' },
  { utility: 'text-caption', sample: 'Captions, hints and metadata' },
  { utility: 'text-eyebrow', sample: 'Eyebrow label' },
];

function TypeScale() {
  return (
    <dl className="flex flex-col gap-5">
      {TYPE_STYLES.map((style) => (
        <div key={style.utility} className="min-w-0">
          <dt className="mb-1 font-mono text-[0.6875rem] text-faint">{style.utility}</dt>
          <dd className={style.utility}>{style.sample}</dd>
        </div>
      ))}
      <div>
        <dt className="mb-1 font-mono text-[0.6875rem] text-faint">mark-ember</dt>
        <dd className="text-title">
          One <span className="mark-ember">emphasised</span> word
        </dd>
      </div>
    </dl>
  );
}

const RADII = ['rounded-xs', 'rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-2xl', 'rounded-full'] as const;
const SHADOWS = ['shadow-xs', 'shadow-md', 'shadow-lg', 'shadow-xl'] as const;
const ANIMATIONS = ['animate-fade-in', 'animate-pop-in', 'animate-rise-in'] as const;

function ShapeAndDepth() {
  const [run, setRun] = useState(0);
  return (
    <div className={STACK}>
      <ul className="flex flex-wrap gap-3">
        {RADII.map((radius) => (
          <li key={radius} className="text-center">
            <span className={cn('block size-14 border border-line-strong bg-surface', radius)} />
            <code className="mt-1 block font-mono text-[0.625rem] text-muted">{radius.replace('rounded-', '')}</code>
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-5">
        {SHADOWS.map((shadow) => (
          <li key={shadow} className="text-center">
            <span className={cn('block h-14 w-20 rounded-lg bg-raised', shadow)} />
            <code className="mt-2 block font-mono text-[0.625rem] text-muted">{shadow}</code>
          </li>
        ))}
      </ul>
      <div className={ROW}>
        {ANIMATIONS.map((animation) => (
          <span key={`${animation}-${run}`} className={cn('rounded-lg bg-brand-soft px-3 py-2 font-mono text-xs text-brand-text', animation)}>
            {animation}
          </span>
        ))}
        <Button size="sm" variant="secondary" onClick={() => setRun((n) => n + 1)}>
          Replay
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stateful demos
// ---------------------------------------------------------------------------

function ButtonStates() {
  const [loading, setLoading] = useState(false);
  const run = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 1500);
  };
  return (
    <div className={ROW}>
      <Button loading={loading} onClick={run}>
        Click to load
      </Button>
      <Button loading>Saving</Button>
      <Button variant="secondary" loading>
        Saving
      </Button>
      <Button disabled>Disabled</Button>
      <Button variant="secondary" disabled>
        Disabled
      </Button>
    </div>
  );
}

function FormDemo() {
  const [plan, setPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [stage, setStage] = useState<string>('growing');
  const [experience, setExperience] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [digest, setDigest] = useState(true);
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Name" required hint="Shown on your profile and next to your posts.">
        <Input placeholder="Your full name" defaultValue="Ada Lovelace" />
      </Field>
      <Field label="Email" error="That does not look like an email address">
        <Input type="email" defaultValue="ada@example" leading={<Mail aria-hidden="true" />} />
      </Field>
      <Field label="Password" labelAction={<a href="#forms" className="underline underline-offset-2">Forgot it?</a>}>
        <PasswordInput defaultValue="correct horse" autoComplete="off" />
      </Field>
      <Field label="Business stage" optional>
        <Select
          value={stage}
          onChange={(event) => setStage(event.target.value)}
          placeholder="Choose a stage"
          options={[
            { value: 'idea', label: 'Idea' },
            { value: 'first-customers', label: 'First customers' },
            { value: 'growing', label: 'Growing' },
            { value: 'scaling', label: 'Scaling' },
          ]}
        />
      </Field>
      <Field label="Search" hideLabel>
        <Input type="search" placeholder="Search lessons" leading={<Search aria-hidden="true" />} trailing={<span className="pr-2"><Kbd>/</Kbd></span>} />
      </Field>
      <Field label="Read only">
        <Input readOnly defaultValue="member-4821" />
      </Field>
      <Field label="Bio" hint="Up to 1,000 characters." className="sm:col-span-2">
        <Textarea placeholder="What are you working on?" rows={3} />
      </Field>
      <Field label="Disabled">
        <Input disabled defaultValue="Not editable" />
      </Field>
      <div className="flex flex-col">
        <Checkbox label="Email me a weekly digest" description="One email on Mondays. No promotions." defaultChecked />
        <Checkbox label="Disabled choice" disabled />
      </div>
      <div className="flex flex-col sm:col-span-2">
        <Switch label="Daily reminder" description="A nudge when your streak is at risk." checked={digest} onChange={(event) => setDigest(event.target.checked)} trailing />
        <Switch label="Compact lists" defaultChecked={false} />
      </div>
      <RadioGroup
        label="Experience"
        value={experience}
        onValueChange={setExperience}
        options={[
          { value: 'beginner', label: 'Beginner', description: 'New to marketing or just starting out.' },
          { value: 'intermediate', label: 'Intermediate', description: 'You have run campaigns before.' },
          { value: 'advanced', label: 'Advanced', description: 'You do this for a living.' },
        ]}
      />
      <div className={STACK}>
        <RadioGroup
          label="Billing period"
          variant="cards"
          columns={2}
          value={plan}
          onValueChange={setPlan}
          options={[
            { value: 'monthly', label: 'Monthly', description: 'Pay as you go.' },
            { value: 'yearly', label: 'Yearly', description: 'Two months free.' },
          ]}
        />
        <div className={ROW}>
          <SegmentedControl
            label="Layout"
            value={layout}
            onValueChange={setLayout}
            options={[
              { value: 'grid', label: 'Grid', icon: LayoutGrid },
              { value: 'list', label: 'List', icon: List },
            ]}
          />
          <SegmentedControl
            label="Billing period"
            size="sm"
            value={plan}
            onValueChange={setPlan}
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'yearly', label: 'Yearly' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

function TagDemo() {
  const [selected, setSelected] = useState<ReadonlyArray<string>>(['Copywriting']);
  const [filters, setFilters] = useState<ReadonlyArray<string>>(['Offers', 'Email']);
  const topics = ['Copywriting', 'Offers', 'Funnels', 'Paid media', 'Email'];
  return (
    <div className={STACK}>
      <div className={ROW}>
        {topics.map((topic) => (
          <Tag
            key={topic}
            selected={selected.includes(topic)}
            onSelectedChange={(on) => setSelected((current) => (on ? [...current, topic] : current.filter((item) => item !== topic)))}
          >
            {topic}
          </Tag>
        ))}
      </div>
      <div className={ROW}>
        <Tag icon={Flame}>Static tag</Tag>
        <Tag size="sm">Small</Tag>
        {filters.map((filter) => (
          <Tag key={filter} onRemove={() => setFilters((current) => current.filter((item) => item !== filter))} removeLabel={`Remove ${filter}`}>
            {filter}
          </Tag>
        ))}
        {filters.length === 0 ? (
          <Button variant="link" size="sm" onClick={() => setFilters(['Offers', 'Email'])}>
            Reset filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function ProgressDemo() {
  const [value, setValue] = useState(42);
  return (
    <div className={STACK}>
      <div className={ROW}>
        <ProgressRing value={value} label="Weekly goal" />
        <ProgressRing value={value} label="Track progress" tone="success" size={56} thickness={6} />
        <ProgressRing value={value} label="Level progress" gradient size={96} thickness={9}>
          <span className="text-center leading-tight">
            <span className="block font-display text-xl font-semibold">7</span>
            <span className="block text-[0.625rem] font-semibold tracking-wider text-muted uppercase">Level</span>
          </span>
        </ProgressRing>
        <Button size="sm" variant="secondary" onClick={() => setValue((current) => (current >= 100 ? 0 : Math.min(100, current + 20)))}>
          Advance
        </Button>
      </div>
      <ProgressBar value={value} label="Track progress" showValue />
      <ProgressBar value={3} max={5} label="Lessons this week" valueText="3 of 5" tone="accent" size="lg" />
      <ProgressBar value={value} label="Quiz score" hideLabel tone="success" size="sm" />
      <ProgressBar value={80} label="XP to next level" valueText="800 / 1,000 XP" tone="gold" />
    </div>
  );
}

function TabsDemo() {
  return (
    <Tabs defaultValue="overview">
      <TabList label="Track sections">
        <Tab value="overview">Overview</Tab>
        <Tab value="lessons" trailing={<Badge size="sm">24</Badge>}>
          Lessons
        </Tab>
        <Tab value="discussion" icon={Mail}>
          Discussion
        </Tab>
        <Tab value="locked" disabled>
          Disabled
        </Tab>
      </TabList>
      <TabPanel value="overview">
        <p className="text-body text-muted">Arrow keys move between tabs, Home and End jump to the ends, and the selection follows focus.</p>
      </TabPanel>
      <TabPanel value="lessons">
        <p className="text-body text-muted">The lessons panel.</p>
      </TabPanel>
      <TabPanel value="discussion">
        <p className="text-body text-muted">The discussion panel.</p>
      </TabPanel>
    </Tabs>
  );
}

function PaginationDemo() {
  const [page, setPage] = useState(5);
  const [loaded, setLoaded] = useState(1);
  const [loading, setLoading] = useState(false);
  const loadMore = () => {
    setLoading(true);
    setTimeout(() => {
      setLoaded((n) => n + 1);
      setLoading(false);
    }, 900);
  };
  return (
    <div className={STACK}>
      <Pagination page={page} pageCount={20} onPageChange={setPage} label="Search results pages" />
      <div>
        <p className="text-center text-caption text-muted">{pluralize(loaded * 10, 'post')} loaded</p>
        <LoadMore hasMore={loaded < 3} loading={loading} onLoadMore={loadMore} endLabel="You are all caught up" />
      </div>
    </div>
  );
}

function OverlayDemo() {
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState<'bottom' | 'right' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [sort, setSort] = useState<'new' | 'top'>('new');
  return (
    <div className={STACK}>
      <div className={ROW}>
        <Button variant="secondary" onClick={() => setDialog(true)}>
          Open dialog
        </Button>
        <Button variant="secondary" onClick={() => setSheet('bottom')}>
          Bottom sheet
        </Button>
        <Button variant="secondary" onClick={() => setSheet('right')}>
          Side sheet
        </Button>
        <Button variant="danger" onClick={() => setConfirm(true)}>
          Confirm dialog
        </Button>
      </div>
      <div className={ROW}>
        <DropdownMenu trigger={<Button variant="secondary" iconRight={Ellipsis}>Menu</Button>}>
          <DropdownMenuLabel>Post</DropdownMenuLabel>
          <DropdownMenuItem icon={Pencil} onSelect={() => toast.info('Edit selected')} trailing="E">
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem icon={Share2} onSelect={() => toast.info('Share selected')}>
            Share
          </DropdownMenuItem>
          <DropdownMenuItem icon={Bookmark} disabled>
            Save (disabled)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup label="Sort by" value={sort} onValueChange={setSort}>
            <DropdownMenuRadioItem value="new">Newest</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="top">Most liked</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={Trash2} danger onSelect={() => setConfirm(true)}>
            Delete
          </DropdownMenuItem>
        </DropdownMenu>
        <DropdownMenu align="end" trigger={<IconButton icon={Ellipsis} label="More actions" variant="secondary" />}>
          <DropdownMenuItem icon={Settings} to="/dev/ui?view=both">
            A router link
          </DropdownMenuItem>
          <DropdownMenuItem icon={ArrowRight} href="https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/">
            An external link
          </DropdownMenuItem>
        </DropdownMenu>
        <Tooltip content="Saved lessons live in your library">
          <IconButton icon={Bookmark} label="Save lesson" title="" />
        </Tooltip>
        <Tooltip content="Tooltips also open on keyboard focus" side="bottom">
          <Button variant="ghost">Hover or focus me</Button>
        </Tooltip>
      </div>
      <div className={ROW}>
        <Button size="sm" variant="secondary" onClick={() => toast.success('Lesson saved', 'Find it under Saved in your library.')}>
          Success toast
        </Button>
        <Button size="sm" variant="secondary" onClick={() => toast.error('Could not publish', 'Check your connection and try again.')}>
          Error toast
        </Button>
        <Button size="sm" variant="secondary" onClick={() => toast.info('A new lesson is out')}>
          Info toast
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => toast({ title: 'Post deleted', action: { label: 'Undo', onClick: () => toast.success('Post restored') } })}
        >
          Toast with action
        </Button>
      </div>

      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="New post"
        description="Share a win, a question or something you shipped."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button onClick={() => setDialog(false)}>Publish</Button>
          </>
        }
      >
        <div className={STACK}>
          <Field label="Title">
            <Input placeholder="Give it a clear headline" data-autofocus="" />
          </Field>
          <Field label="Body">
            <Textarea placeholder="Markdown is supported" />
          </Field>
        </div>
      </Dialog>

      <Sheet open={sheet !== null} side={sheet ?? 'bottom'} onClose={() => setSheet(null)} title="Filters" description="Narrow the library down.">
        <div className={STACK}>
          <Checkbox label="Only free lessons" />
          <Checkbox label="Not started yet" defaultChecked />
          <Checkbox label="Under 10 minutes" />
          <Button fullWidth onClick={() => setSheet(null)}>
            Show results
          </Button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this post?"
        description="Replies will be removed with it. This cannot be undone."
        confirmLabel="Delete post"
        tone="danger"
        onConfirm={() => new Promise<void>((resolve) => setTimeout(resolve, 700)).then(() => void toast.success('Post deleted'))}
      />
    </div>
  );
}

const MARKDOWN_SAMPLE = `## The value equation

A strong offer raises the **dream outcome** and the *perceived likelihood* of getting it, while it lowers the
time delay and the effort involved. Read the [library](/learn) or the
[WAI-ARIA authoring practices](https://www.w3.org/WAI/ARIA/apg/) for how this page is built.

> People do not buy products. They buy better versions of themselves.

1. Name the outcome
2. Remove the risk
3. ~~Add more features~~ Cut what does not matter

- [x] Write the headline
- [ ] Test it against the control

| Lever | Direction | Example |
| --- | --- | --- |
| Dream outcome | Up | "Double your booked calls" |
| Time delay | Down | "First result in 14 days" |

Inline \`code\` and a block:

\`\`\`ts
const value = (outcome * likelihood) / (delay * effort);
\`\`\`

<script>window.rawHtmlIsNeverRendered = true</script>
`;

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const SECTIONS = [
  { id: 'foundations', label: 'Foundations' },
  { id: 'actions', label: 'Actions' },
  { id: 'forms', label: 'Forms' },
  { id: 'surfaces', label: 'Surfaces' },
  { id: 'data', label: 'Data display' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'overlays', label: 'Overlays' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'content', label: 'Content' },
] as const;

function isView(value: string | null): value is View {
  return value === 'both' || value === 'light' || value === 'dark';
}

export default function UiGallery() {
  useDocumentTitle('UI gallery');
  const [params, setParams] = useSearchParams();
  const requested = params.get('view');
  const view: View = isView(requested) ? requested : 'both';
  const setView = (next: View) => setParams(next === 'both' ? {} : { view: next }, { replace: true });

  return (
    <ViewContext value={view}>
      <div className="min-h-dvh">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 pt-(--safe-top) backdrop-blur-md">
          <div className="page-container flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <Link to="/" className="rounded-lg" aria-label="Start page">
              <Logo size="sm" />
            </Link>
            <SegmentedControl
              label="Themes shown"
              size="sm"
              value={view}
              onValueChange={setView}
              options={[
                { value: 'both', label: 'Both' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </div>
          <nav aria-label="Gallery sections" className="page-container scrollbar-none -mt-1 flex gap-1 overflow-x-auto pb-2">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="inline-flex h-9 shrink-0 items-center rounded-full px-3 text-sm font-medium text-muted hover:bg-fg/7 hover:text-fg"
              >
                {section.label}
              </a>
            ))}
          </nav>
        </header>

        <main id="main" className="page-container flex flex-col gap-12 py-10">
          <PageHeader
            eyebrow="Design system"
            title="UI gallery"
            description="Every component exported from src/ui, in the light and the dark theme. Build screens from these; do not restyle them per feature."
            className="mb-0 sm:mb-0"
          />

          <GallerySection id="foundations" title="Foundations" description="Colour tokens, the type scale, radii, elevation and motion. All of them are CSS variables that switch with the theme.">
            <Specimen title="Colour tokens" note="bg-*, text-*, border-* utilities exist for every token">
              <Swatches />
            </Specimen>
            <Specimen title="Type scale" note="Fraunces for display styles, Instrument Sans for everything else">
              <TypeScale />
            </Specimen>
            <Specimen title="Radii, elevation and motion" note="Animations collapse when the system asks for reduced motion">
              <ShapeAndDepth />
            </Specimen>
            <Specimen title="Logo" className={ROW}>
              <Logo size="lg" />
              <Logo />
              <Logo size="sm" />
              <LogoMark size={44} />
            </Specimen>
          </GallerySection>

          <GallerySection id="actions" title="Actions" description="Button renders a button, a router link (to) or an anchor (href). IconButton always needs a label.">
            <Specimen title="Button variants" className={ROW}>
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="accent">Accent</Button>
              <Button variant="inverse">Inverse</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="link">Link</Button>
            </Specimen>
            <Specimen title="Sizes and icons" className={ROW}>
              <Button size="sm" icon={Plus}>
                Small
              </Button>
              <Button icon={Plus}>Medium</Button>
              <Button size="lg" iconRight={ArrowRight}>
                Large
              </Button>
              <Button to="/dev/ui" variant="secondary" iconRight={ArrowRight}>
                Router link
              </Button>
              <Button href="https://www.w3.org/WAI/" variant="ghost">
                External link
              </Button>
            </Specimen>
            <Specimen title="Loading and disabled">
              <ButtonStates />
            </Specimen>
            <Specimen title="Full width">
              <Button fullWidth size="lg" iconRight={ArrowRight}>
                Continue
              </Button>
            </Specimen>
            <Specimen title="IconButton" className={ROW}>
              <IconButton icon={Heart} label="Like" />
              <IconButton icon={Bookmark} label="Save" variant="secondary" />
              <IconButton icon={Plus} label="New post" variant="primary" />
              <IconButton icon={Trash2} label="Delete" variant="danger" />
              <IconButton icon={Bell} label="Notifications, 3 unread" badge={<CountBadge count={3} />} />
              <IconButton icon={Heart} label="Like" size="sm" />
              <IconButton icon={Heart} label="Like" size="lg" variant="secondary" />
              <IconButton icon={Heart} label="Saving" loading />
            </Specimen>
          </GallerySection>

          <GallerySection id="forms" title="Forms" description="Wrap a control in Field to get its label, hint and error wired up. Controls are 44px tall on touch screens.">
            <Specimen title="Fields and choices">
              <FormDemo />
            </Specimen>
          </GallerySection>

          <GallerySection id="surfaces" title="Surfaces and layout" description="Cards, page headers and sections give every screen the same rhythm.">
            <Specimen title="Card variants" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(['surface', 'raised', 'outline', 'sunken', 'brand', 'inverse'] as const).map((variant) => (
                <Card key={variant} variant={variant} padding="sm">
                  <p className="text-subheading capitalize">{variant}</p>
                  <p className="mt-1 text-caption opacity-70">variant=&quot;{variant}&quot;</p>
                </Card>
              ))}
            </Specimen>
            <Specimen title="Composed cards" className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader eyebrow="Track" title="Offers that sell" description="Build an offer people feel silly saying no to." action={<Badge tone="gold">Pro</Badge>} />
                <ProgressBar value={9} max={24} label="Progress" valueText="9 of 24 lessons" />
                <CardFooter>
                  <Button size="sm">Continue</Button>
                  <Button size="sm" variant="ghost">
                    Syllabus
                  </Button>
                </CardFooter>
              </Card>
              <Card to="/dev/ui" as="article">
                <CardTitle>A card that is a link</CardTitle>
                <CardDescription>The whole surface is clickable and lifts on hover.</CardDescription>
              </Card>
            </Specimen>
            <Specimen title="PageHeader and Section">
              <PageHeader
                eyebrow="Learn"
                title="The library"
                description="Practical lessons, grouped into tracks you can finish."
                back={{ to: '/dev/ui', label: 'Back' }}
                actions={
                  <>
                    <Button variant="secondary" icon={Bookmark}>
                      Saved
                    </Button>
                    <Button icon={Search}>Search</Button>
                  </>
                }
              />
              <Section title="Continue" description="Pick up where you left off." action={<Button variant="link">See all</Button>}>
                <Card variant="sunken" padding="sm">
                  <p className="text-caption text-muted">Section content</p>
                </Card>
              </Section>
              <Section title="Dividers and keys" headingLevel={3}>
                <div className={STACK}>
                  <Divider />
                  <Divider label="or" />
                  <p className="text-body">
                    Press <Kbd>/</Kbd> to search, or <Kbd>Ctrl</Kbd> <Kbd>K</Kbd>.
                  </p>
                </div>
              </Section>
            </Specimen>
          </GallerySection>

          <GallerySection id="data" title="Data display" description="Badges, tags, avatars, progress and the shared formatters.">
            <Specimen title="Badge" className={STACK}>
              {(['soft', 'solid', 'outline'] as const).map((variant) => (
                <div key={variant} className={ROW}>
                  {TONES.map((tone) => (
                    <Badge key={tone} tone={tone} variant={variant} className="capitalize">
                      {tone}
                    </Badge>
                  ))}
                </div>
              ))}
              <div className={ROW}>
                <Badge tone="success" dot>
                  Online
                </Badge>
                <Badge tone="accent" icon={Flame}>
                  12-day streak
                </Badge>
                <Badge size="sm" tone="brand">
                  Small
                </Badge>
                <CountBadge count={3} />
                <CountBadge count={128} tone="brand" />
              </div>
            </Specimen>
            <Specimen title="Tag">
              <TagDemo />
            </Specimen>
            <Specimen title="Avatar" note="Initials on a colour derived from the seed, so a member looks the same everywhere" className={STACK}>
              <div className={ROW}>
                {(['xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const).map((size) => (
                  <Avatar key={size} name="Ada Lovelace" seed="u_ada" size={size} />
                ))}
              </div>
              <div className={ROW}>
                {PEOPLE.map((person) => (
                  <Avatar key={person.id} name={person.name} seed={person.id} />
                ))}
                <Avatar name="Growth Space" seed="space_growth" square />
                <Avatar name="Grace Hopper" seed="u_grace" badge={<span className="block size-3 rounded-full bg-success ring-2 ring-canvas" />} />
                <AvatarGroup people={PEOPLE} max={4} />
              </div>
            </Specimen>
            <Specimen title="ProgressBar and ProgressRing">
              <ProgressDemo />
            </Specimen>
            <Specimen title="RelativeTime and formatters">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="font-mono text-xs text-faint">RelativeTime</dt>
                <dd>
                  <RelativeTime date={OPENED_AT - 5 * MINUTE} /> · <RelativeTime date={OPENED_AT - 3 * HOUR} short /> · <RelativeTime date={OPENED_AT + 2 * DAY} />
                </dd>
                <dt className="font-mono text-xs text-faint">formatRelativeTime</dt>
                <dd>{formatRelativeTime(OPENED_AT - DAY, OPENED_AT)}</dd>
                <dt className="font-mono text-xs text-faint">formatShortRelativeTime</dt>
                <dd>{formatShortRelativeTime(OPENED_AT - 9 * DAY, OPENED_AT)}</dd>
                <dt className="font-mono text-xs text-faint">formatNumber</dt>
                <dd>{formatNumber(12840)}</dd>
                <dt className="font-mono text-xs text-faint">formatCompactNumber</dt>
                <dd>{formatCompactNumber(12840)}</dd>
                <dt className="font-mono text-xs text-faint">formatPercent</dt>
                <dd>{formatPercent(0.4267)}</dd>
                <dt className="font-mono text-xs text-faint">formatMoney</dt>
                <dd>{formatMoney(49, 'usd')}</dd>
                <dt className="font-mono text-xs text-faint">formatDuration</dt>
                <dd>{formatDuration(95)}</dd>
                <dt className="font-mono text-xs text-faint">formatDate</dt>
                <dd>
                  {formatDate(OPENED_AT)} · {formatDate(OPENED_AT, 'long')}
                </dd>
                <dt className="font-mono text-xs text-faint">formatDateTime</dt>
                <dd>{formatDateTime(OPENED_AT)}</dd>
                <dt className="font-mono text-xs text-faint">pluralize</dt>
                <dd>
                  {pluralize(1, 'lesson')} · {pluralize(3, 'reply', 'replies')}
                </dd>
              </dl>
            </Specimen>
          </GallerySection>

          <GallerySection id="navigation" title="Navigation" description="Tabs for views inside a page, NavTabs for views with their own URL, and two ways to page through lists.">
            <Specimen title="Tabs">
              <TabsDemo />
            </Specimen>
            <Specimen title="NavTabs">
              <NavTabs
                label="Gallery views"
                items={[
                  { to: '/dev/ui', label: 'Gallery', icon: LayoutGrid, end: true },
                  { to: '/dev/ui/tokens', label: 'Another route', icon: List },
                  { to: '/dev/ui/events', label: 'Events', icon: CalendarDays },
                ]}
              />
            </Specimen>
            <Specimen title="Pagination and LoadMore">
              <PaginationDemo />
            </Specimen>
          </GallerySection>

          <GallerySection id="overlays" title="Overlays" description="Dialogs and sheets trap focus, close on Escape and return focus to their trigger. Menus and tooltips follow the keyboard.">
            <Specimen title="Dialog, Sheet, DropdownMenu, Tooltip and Toast" note="Overlays opened from a themed block carry its theme">
              <OverlayDemo />
            </Specimen>
          </GallerySection>

          <GallerySection id="feedback" title="Feedback and states" description="Every data view handles loading, empty and error. These are the pieces.">
            <Specimen title="Alert" className="flex flex-col gap-3">
              <Alert tone="info" title="Invitation only">
                You will need the code from your invite.
              </Alert>
              <Alert tone="success">Your changes are saved.</Alert>
              <Alert tone="warning" title="Your AI credits are running low" actions={<Button size="sm">Add credits</Button>}>
                12 credits left this month.
              </Alert>
              <Alert tone="danger" onDismiss={() => undefined}>
                That email and password do not match an account.
              </Alert>
              <Alert tone="neutral" icon={Sparkles}>
                A neutral note with a custom icon.
              </Alert>
            </Specimen>
            <Specimen title="Spinner, PageLoader and Skeleton" className={STACK}>
              <div className={ROW}>
                <Spinner size="xs" />
                <Spinner size="sm" />
                <Spinner />
                <Spinner size="lg" className="text-brand-text" />
              </div>
              <PageLoader className="min-h-24 rounded-lg border border-dashed border-line" label="Loading the page" />
              <SkeletonGroup label="Loading lessons" className="flex items-start gap-4">
                <Skeleton circle className="size-12 shrink-0" />
                <div className="flex-1">
                  <Skeleton className="mb-3 h-5 w-40" />
                  <SkeletonText lines={3} />
                </div>
              </SkeletonGroup>
            </Specimen>
            <Specimen title="EmptyState" className="grid gap-4 md:grid-cols-2">
              <Card padding="none">
                <EmptyState
                  icon={Inbox}
                  title="No messages yet"
                  description="Start a conversation with a member you met in the community."
                  action={{ label: 'Find members', to: '/dev/ui' }}
                  secondaryAction={{ label: 'Not now', onClick: () => undefined }}
                />
              </Card>
              <Card padding="none">
                <EmptyState size="sm" headingLevel={3} icon={Bookmark} title="Nothing saved" description="Lessons you save appear here." />
              </Card>
            </Specimen>
            <Specimen title="ErrorState" className="grid gap-4 md:grid-cols-2">
              <Card padding="none">
                <ErrorState error={new ApiError('internal', 'The server could not load your lessons.', { status: 500 })} onRetry={() => undefined} />
              </Card>
              <Card padding="none">
                <ErrorState size="sm" error={new ApiError('network', 'You are offline. Check your connection and try again.')} onRetry={() => undefined} />
              </Card>
            </Specimen>
            <Specimen title="UpgradePrompt" note="Also what ErrorState renders for an upgrade_required error and what RequireTier shows" className={STACK}>
              <UpgradePrompt tier="pro" feature="Live events" />
              <UpgradePrompt tier="pro" feature="This lesson" compact />
            </Specimen>
          </GallerySection>

          <GallerySection id="content" title="Content" description="Markdown renders member and library writing safely; Prose styles long-form content you render yourself.">
            <Specimen title="Markdown" note="GFM, no raw HTML, external links open in a new tab, code blocks can be copied">
              <Markdown>{MARKDOWN_SAMPLE}</Markdown>
            </Specimen>
            <Specimen title="Markdown (compact)" note="For comments, chat messages and cards">
              <Markdown compact>{'A **compact** reply with a [link](https://www.w3.org/) and `inline code`.\n\n- one\n- two'}</Markdown>
            </Specimen>
            <Specimen title="Prose and CopyButton" className={STACK}>
              <Prose>
                <h3>Write for one reader</h3>
                <p>
                  Prose gives hand-written JSX the same typography as Markdown. Use <code>not-prose</code> to opt a child out.
                </p>
                <blockquote>Clear beats clever.</blockquote>
              </Prose>
              <div className={ROW}>
                <code className="rounded-md border border-line bg-sunken px-2 py-1 font-mono text-xs">GUILD-INVITE-2026</code>
                <CopyButton text="GUILD-INVITE-2026" label="Copy code" />
              </div>
            </Specimen>
          </GallerySection>
        </main>
      </div>
    </ViewContext>
  );
}
