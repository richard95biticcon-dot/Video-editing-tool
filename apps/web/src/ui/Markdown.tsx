import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link, useInRouterContext } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { Prose } from './Prose.tsx';

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API unavailable (insecure context, older webview): fall back to a hidden textarea.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** A button that copies text and confirms it, visually and to screen readers. */
export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onClick = async () => {
    if (!(await copyText(text))) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={() => void onClick()}
      className={cn(
        'touch-target inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-muted transition-colors duration-(--duration-fast) hover:bg-fg/10 hover:text-fg',
        className,
      )}
    >
      <Icon className={cn('size-3.5', copied && 'text-success-text')} aria-hidden="true" />
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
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

export interface MarkdownProps {
  /** Markdown source (GitHub-flavoured). Raw HTML in the source is never rendered. */
  children: string;
  /** Tighter type for comments, chat messages and cards. */
  compact?: boolean;
  className?: string;
}

/**
 * Renders member- and library-authored Markdown safely: GFM tables, task lists and strikethrough,
 * no raw HTML, sanitised URLs, external links in a new tab with `noopener`, tables that scroll on
 * phones and code blocks with a copy button.
 */
export function Markdown({ children, compact = false, className }: MarkdownProps) {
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
        <table className="w-full min-w-max border-collapse text-left text-sm [&_td]:border-t [&_td]:border-line [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top [&_th]:bg-wash [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-xs [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted [&_th]:uppercase [&_tbody_tr:hover]:bg-fg/3">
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
