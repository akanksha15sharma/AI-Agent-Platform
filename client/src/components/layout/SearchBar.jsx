import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bot, Compass, MessagesSquare, Search, Workflow, X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useDismiss } from '../../hooks/useDismiss';
import { useGlobalSearch } from '../../hooks/useGlobalSearch';
import { flattenSearchGroups, nextSearchIndex, SEARCH_GROUPS } from '../../features/search/searchLogic';
import Button from '../ui/Button';

const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];
const icons = { agents: Bot, conversations: MessagesSquare, templates: Compass, workflows: Workflow };

export default function SearchBar({ className }) {
  const rootRef = useRef(null), inputRef = useRef(null);
  const id = useId();
  const listId = `${id}-results`;
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState(null);
  const search = useGlobalSearch(query, open);
  const items = flattenSearchGroups(search.groups);
  const activeIndex = items.findIndex((item) => item.key === activeKey);
  const activeId = activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined;
  const signature = items.map((item) => item.key).join('|');
  const dismiss = useCallback(() => { setOpen(false); setActiveKey(null); }, []);
  useDismiss(rootRef, dismiss, open);
  useEffect(() => { dismiss(); }, [location.key, dismiss]);
  useEffect(() => {
    if (activeId && open) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId, signature, open]);
  useEffect(() => {
    const handleKeyDown = (event) => {
      const active = document.activeElement;
      if (document.querySelector('dialog[open]')) return;
      const typing = TYPING_TAGS.includes(active?.tagName) || active?.isContentEditable;
      if (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault(); inputRef.current?.focus(); setOpen(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);
  function selected() { dismiss(); setQuery(''); inputRef.current?.blur(); }
  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); setOpen(true);
      const index = nextSearchIndex(activeIndex, event.key === 'ArrowDown' ? 1 : -1, items.length);
      setActiveKey(index >= 0 ? items[index].key : null);
    } else if (event.key === 'Enter' && open && activeIndex >= 0) {
      event.preventDefault(); const href = items[activeIndex].href; selected(); navigate(href);
    } else if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); dismiss();
    } else if (open && activeIndex >= 0 && ['Home', 'End'].includes(event.key)) {
      event.preventDefault(); setActiveKey(items[event.key === 'Home' ? 0 : items.length - 1]?.key || null);
    }
  }
  return <div ref={rootRef} role="search" className={cn('relative', className)} onBlur={(event) => { if (!rootRef.current?.contains(event.relatedTarget)) dismiss(); }}>
    <label htmlFor={`${id}-input`} className="sr-only">Search agents, conversations, templates, and workflows</label>
    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-subtle" aria-hidden="true" />
    <input ref={inputRef} id={`${id}-input`} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={open ? activeId : undefined} aria-describedby={`${id}-help`} value={query} onChange={(event) => { setQuery(event.target.value); setActiveKey(null); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keyDown} maxLength={100} autoComplete="off" placeholder="Search agents, chats, templates…" className="h-10 w-full rounded-lg border border-line bg-surface-muted pl-9 pr-9 text-sm placeholder:text-subtle focus:border-accent focus:bg-surface focus:outline-none focus:ring-4 focus:ring-brand-100" />
    {query ? <button type="button" aria-label="Clear global search" onClick={() => { setQuery(''); setActiveKey(null); inputRef.current?.focus(); setOpen(true); }} className="absolute right-2 top-2 rounded p-1 text-subtle hover:text-body"><X className="h-4 w-4" aria-hidden="true" /></button> : <kbd className="pointer-events-none absolute right-2.5 top-2.5 hidden rounded border border-line bg-surface px-1.5 text-xs text-subtle md:block">/</kbd>}
    <span id={`${id}-help`} className="sr-only">Type at least two characters. Use arrow keys to select, Enter to open, and Escape to close.</span>
    {open && <div className="fixed inset-x-4 top-[8.5rem] z-50 max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-xl border border-line bg-surface shadow-xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[32rem]">
      <div className="border-b border-line px-4 py-3 text-xs text-muted" role="status" aria-live="polite">{!search.eligible ? 'Type at least 2 characters to search.' : search.loading ? 'Searching your saved records…' : `${items.length} results shown`}</div>
      {search.error && <div role="alert" className="space-y-2 border-b border-danger/20 bg-danger-soft p-3"><p className="text-sm text-danger">Could not search saved records: {search.error} You can still search the predefined templates.</p><Button size="sm" variant="secondary" onClick={() => { inputRef.current?.focus(); search.retry(); }}>Try again</Button></div>}
      <div id={listId} role="listbox" aria-label="Categorized search results" className="max-h-[60vh] overflow-y-auto py-1">
        {SEARCH_GROUPS.map(({ key, label }) => {
          const group = items.filter((item) => item.type === key);
          const Icon = icons[key];
          return group.length > 0 && <div key={key} role="group" aria-label={label}><div role="presentation" className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-subtle">{label}{search.hasMore[key] ? ' · more matches available' : ''}</div>{group.map((item) => {
            const index = items.findIndex((row) => row.key === item.key);
            return <Link key={item.key} id={`${id}-option-${index}`} to={item.href} role="option" aria-selected={item.key === activeKey} tabIndex={-1} onPointerMove={() => setActiveKey(item.key)} onMouseDown={(event) => event.preventDefault()} onClick={selected} className={`flex gap-3 px-4 py-3 outline-none ${item.key === activeKey ? 'bg-brand-50' : 'hover:bg-surface-muted'}`}><Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" /><span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{item.title}</span><span className="block truncate text-xs text-muted">{item.subtitle || label}</span></span></Link>;
          })}</div>;
        })}
      </div>
      {search.eligible && !search.loading && !search.error && !items.length && <p role="status" className="px-4 py-8 text-center text-sm text-muted">No matches found. Try another name or keyword.</p>}
      <div className="border-t border-line px-4 py-2 text-xs text-subtle">↑ ↓ select · Enter opens · Esc closes. Up to 5 per category; refine your search for more.</div>
    </div>}
  </div>;
}
