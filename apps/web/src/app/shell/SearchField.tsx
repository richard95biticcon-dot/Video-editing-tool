import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Input, Kbd } from '@/ui';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * The global search box in the top bar. Submitting opens /search?q=…; on the search page it mirrors the
 * current query. "/" (or Ctrl/Cmd + K) focuses it from anywhere.
 */
export function SearchField() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const onSearchPage = location.pathname === '/search';
  const urlQuery = onSearchPage ? (params.get('q') ?? '') : '';
  const [value, setValue] = useState(urlQuery);
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  const input = useRef<HTMLInputElement>(null);

  // Follow the URL (back / forward, a search started elsewhere) without fighting what is being typed.
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery);
    setValue(urlQuery);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = (event.key === '/' && !isTyping(event.target)) || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey));
      if (!shortcut || event.altKey) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const query = value.trim();
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
  };

  return (
    <form role="search" onSubmit={onSubmit} className="w-full max-w-md">
      <Input
        ref={input}
        type="search"
        name="q"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search lessons, people and posts"
        aria-label="Search"
        autoComplete="off"
        enterKeyHint="search"
        leading={<Search aria-hidden="true" />}
        trailing={
          <span className="pointer-events-none pr-2" aria-hidden="true">
            <Kbd>/</Kbd>
          </span>
        }
        className="rounded-full border-line bg-wash shadow-none focus:bg-surface [&::-webkit-search-cancel-button]:hidden"
      />
    </form>
  );
}
