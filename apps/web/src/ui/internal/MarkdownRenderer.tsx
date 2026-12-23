import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link, useInRouterContext } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import { CopyButton } from '../CopyButton.tsx';
import type { MarkdownProps } from '../Markdown.tsx';
import { Prose } from '../Prose.tsx';

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** Columns of a Markdown table, read from its first row. */
function columnCount(table: { children: ReadonlyArray<unknown> } | undefined): number {
  interface El {
    type?: string;
    tagName?: string;
    children?: ReadonlyArray<unknown>;
  }
  const elements = (parent: El | undefined, tag?: string): El[] =>
    ((parent?.children ?? []) as El[]).filter((child) => child.type === 'element' && (tag === undefined || child.tagName === tag));
  const section = elements(table as El).find((child) => child.tagName === 'thead' || child.tagName === 'tbody');
  return elements(elements(section, 'tr')[0]).length;
}

/**
 * The narrowest a table may get before it scrolls sideways instead. Up to three columns there is no minimum:
 * on a phone their sentences wrap, which reads better than a table that runs off the screen. From four columns
 * on, each gets about 7.5rem and the table scrolls inside its frame.
 */
function tableMinWidth(columns: number): string | undefined {
  return columns <= 3 ? undefined : `${Math.min(columns, 8) * 7.5}rem`;
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const code = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children : null;
  const language = /language-([\w+-]+)/.exec(code?.props.className ?? '')?.[1];
  const text = textOf(code ? code.props.children : children).replace(/\n$/, '');
  return (
    <div className="not-prose my-6 overflow-hidden rounded-lg border border-line bg-sunken">
      <div className="flex items-center justify-between gap-3 border-b border-line py-1 pr-1.5 pl-4">
        <span className="text-eyebrow text-faint">{language ?? 'text'}</span>
        <CopyButton text={text} />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed text-fg" tabIndex={0}>
        <code>{text}</code>
      </pre>
    </div>
  );
}

function MarkdownLink({ href, children, inRouter }: { href?: string; children?: ReactNode; inRouter: boolean }) {
  if (!href) return <span>{children}</span>;
  if (href.startsWith('#')) return <a href={href}>{children}</a>;
  if (href.startsWith('/') && !href.startsWith('//')) {
    return inRouter ? <Link to={href}>{children}</Link> : <a href={href}>{children}</a>;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** True for a picture the app itself hosts: a path on this site, or a full address on this site's origin. */
function isOwnImage(src: string): boolean {
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    return new URL(src).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Pictures in Markdown. Members write Markdown (posts, comments, messages) and so does the AI coach, and a
 * picture loads as soon as the text is on screen: an address on someone else's server would tell that server
 * who read what, when and from where, and could carry text out in its query string. So only pictures hosted
 * by the app itself are shown; any other becomes a link the reader may choose to follow.
 */
function MarkdownImage({ src, alt, inRouter }: { src?: string; alt?: string; inRouter: boolean }) {
  if (!src) return null;
  if (isOwnImage(src)) return <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="rounded-lg border border-line" />;
  return (
    <MarkdownLink href={src} inRouter={inRouter}>
      {alt?.trim() ? `Image: ${alt.trim()}` : 'Image'}
    </MarkdownLink>
  );
}

/** The react-markdown implementation behind <Markdown>. Loaded on demand: import Markdown from '@/ui' instead. */
export default function MarkdownRenderer({ children, compact = false, className }: MarkdownProps) {
  const inRouter = useInRouterContext();
  const components: Components = {
    a: ({ href, children: linkChildren }) => (
      <MarkdownLink href={href} inRouter={inRouter}>
        {linkChildren}
      </MarkdownLink>
    ),
    pre: ({ children: preChildren }) => <CodeBlock>{preChildren}</CodeBlock>,
    table: ({ node, children: tableChildren }) => (
      <div className="not-prose my-6 overflow-x-auto rounded-lg border border-line" tabIndex={0} role="group" aria-label="Table">
        <table
          style={{ minWidth: tableMinWidth(columnCount(node)) }}
          className="w-full border-collapse text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top sm:[&_td]:px-4 [&_th]:bg-wash [&_th]:px-3 [&_th]:py-2.5 sm:[&_th]:px-4 [&_th]:text-xs [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted [&_th]:whitespace-nowrap [&_th]:uppercase [&_tbody_tr:hover]:bg-fg/3">
          {tableChildren}
        </table>
      </div>
    ),
    img: ({ src, alt }) => <MarkdownImage src={typeof src === 'string' ? src : undefined} alt={alt} inRouter={inRouter} />,
    input: ({ checked, type }) => (type === 'checkbox' ? <input type="checkbox" checked={Boolean(checked)} readOnly disabled className="mr-1.5 size-4 translate-y-0.5 accent-(--brand)" /> : null),
  };

  return (
    <Prose compact={compact} className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {children}
      </ReactMarkdown>
    </Prose>
  );
}
