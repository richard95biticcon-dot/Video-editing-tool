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
    table: ({ children: tableChildren }) => (
      <div className="not-prose my-6 overflow-x-auto rounded-lg border border-line" tabIndex={0} role="group" aria-label="Table">
        <table className="w-full min-w-[30rem] border-collapse text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top [&_th]:bg-wash [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-xs [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted [&_th]:whitespace-nowrap [&_th]:uppercase [&_tbody_tr:hover]:bg-fg/3">
          {tableChildren}
        </table>
      </div>
    ),
    img: ({ src, alt }) => (typeof src === 'string' ? <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="rounded-lg border border-line" /> : null),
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
