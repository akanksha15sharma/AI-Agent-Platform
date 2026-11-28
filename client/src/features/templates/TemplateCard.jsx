import { Eye, Plus } from 'lucide-react';
import { categoryMeta } from '../agents/agentMeta';
import { templateCreationPath } from './templateCatalog';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function TemplateCard({ template, onPreview }) {
  const { icon: Icon, label } = categoryMeta[template.category];
  return <Card className="flex flex-col p-5 transition-shadow hover:shadow-md">
    <div className="mb-4 flex items-center justify-between gap-3"><span className="rounded-lg bg-brand-50 p-3 text-brand-600"><Icon className="h-5 w-5" aria-hidden="true" /></span><Badge>{label}</Badge></div>
    <h2 className="text-lg font-semibold">{template.name}</h2>
    <p className="mt-2 text-sm leading-relaxed text-slate-600">{template.description}</p>
    <ul aria-label="Template tags" className="mb-5 mt-3 flex flex-wrap gap-2">{template.tags.map((tag) => <li key={tag} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-500">{tag}</li>)}</ul>
    <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-4"><Button size="sm" variant="secondary" onClick={() => onPreview(template)} aria-label={`Preview ${template.name}`}><Eye className="h-4 w-4" aria-hidden="true" />Preview</Button><Button size="sm" to={templateCreationPath(template.id)} aria-label={`Use ${template.name} template`}><Plus className="h-4 w-4" aria-hidden="true" />Use Template</Button></div>
  </Card>;
}
