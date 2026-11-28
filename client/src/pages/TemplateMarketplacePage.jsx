import { useSearchParams } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { categoryMeta } from '../features/agents/agentMeta';
import { filterTemplates, getTemplate } from '../features/templates/templateCatalog';
import TemplateCard from '../features/templates/TemplateCard';
import TemplateFilters from '../features/templates/TemplateFilters';
import TemplatePreview from '../features/templates/TemplatePreview';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

export default function TemplateMarketplacePage() {
  const [params, setParams] = useSearchParams();
  const preview = getTemplate(params.get('preview'));
  const query = (params.get('q') || '').slice(0, 200);
  const category = Object.hasOwn(categoryMeta, params.get('category')) ? params.get('category') : 'all';
  const matching = filterTemplates(query);
  const templates = filterTemplates(query, category);
  const counts = { all: matching.length };
  matching.forEach((template) => { counts[template.category] = (counts[template.category] || 0) + 1; });
  function change(key, value) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }
  const reset = () => setParams({}, { replace: true });
  return <div className="space-y-6">
    <div><h1 className="text-3xl font-semibold">Agent Template Marketplace</h1><p className="mt-2 max-w-2xl text-slate-600">Start with a predefined template, preview its instructions, and customize your own private agent.</p></div>
    <TemplateFilters query={query} category={category} counts={counts} onQuery={(value) => change('q', value)} onCategory={(value) => change('category', value)} onReset={reset} />
    <p role="status" aria-live="polite" className="text-sm text-slate-500">{templates.length} {templates.length === 1 ? 'template' : 'templates'} found</p>
    {templates.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{templates.map((template) => <TemplateCard key={template.id} template={template} onPreview={(template) => change('preview', template.id)} />)}</div> : <Card><EmptyState icon={Compass} title="No matching templates" description="Try different search words or another category."><Button variant="secondary" onClick={reset}>Reset filters</Button></EmptyState></Card>}
    {preview && <TemplatePreview template={preview} onClose={() => change('preview', '')} />}
  </div>;
}
