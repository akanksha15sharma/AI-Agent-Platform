import { categoryMeta } from '../agents/agentMeta';
import { templateCreationPath } from './templateCatalog';
import Dialog from '../../components/ui/Dialog';
import Button from '../../components/ui/Button';

export default function TemplatePreview({ template, onClose }) {
  return <Dialog open title={template.name} description={`${categoryMeta[template.category].label} template`} onClose={onClose} className="max-w-2xl" footer={<><Button variant="secondary" onClick={onClose}>Close preview</Button><Button to={templateCreationPath(template.id)}>Use Template</Button></>}>
    <p className="text-muted">{template.description}</p>
    <section><h3 className="mb-2 font-semibold">Agent instructions</h3><p className="whitespace-pre-wrap rounded-xl bg-surface-muted p-4 text-sm leading-relaxed text-body">{template.instructions}</p></section>
    <section><h3 className="mb-2 font-semibold">Try asking</h3><ul className="list-disc space-y-2 pl-5 text-sm text-muted">{template.samplePrompts.map((prompt) => <li key={prompt}>{prompt}</li>)}</ul></section>
    <p className="text-xs text-muted">Review and customize the prefilled draft before saving your own agent.</p>
  </Dialog>;
}
