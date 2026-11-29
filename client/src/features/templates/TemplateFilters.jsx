import { Search } from 'lucide-react';
import { categoryMeta } from '../agents/agentMeta';
import Button from '../../components/ui/Button';

export default function TemplateFilters({ query, category, counts, onQuery, onCategory, onReset }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3"><div className="relative min-w-0 flex-1"><label htmlFor="template-search" className="sr-only">Search templates</label><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-subtle" aria-hidden="true" /><input id="template-search" value={query} onChange={(event) => onQuery(event.target.value)} maxLength={200} placeholder="Search templates by name, description, or tags" autoComplete="off" className="h-10 w-full rounded-lg border border-line-strong bg-surface pl-9 pr-3 text-sm focus:outline-accent" /></div><Button variant="ghost" onClick={onReset} disabled={!query && category === 'all'}>Reset filters</Button></div>
    <div role="group" aria-label="Template categories" className="flex flex-wrap gap-2">{[['all', { label: 'All categories' }], ...Object.entries(categoryMeta)].map(([value, meta]) => <button type="button" key={value} aria-pressed={category === value} onClick={() => onCategory(value)} className={`rounded-full border px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-accent ${category === value ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-muted hover:bg-surface-muted'}`}>{meta.label} <span className="ml-1 opacity-75">{counts[value] || 0}</span></button>)}</div>
  </div>;
}
