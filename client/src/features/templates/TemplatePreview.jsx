import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { categoryMeta } from '../agents/agentMeta';
import { templateCreationPath } from './templateCatalog';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';

export default function TemplatePreview({ template, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); document.body.style.overflow = overflow; };
  }, []);
  return <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/50">
    <div className="space-y-5 p-6">
      <div className="flex items-start justify-between gap-4"><div><p className="mb-1 text-sm font-medium text-brand-600">{categoryMeta[template.category].label} template</p><h2 id={titleId} className="text-2xl font-semibold">{template.name}</h2></div><IconButton label="Close template preview" onClick={onClose}><X className="h-5 w-5" aria-hidden="true" /></IconButton></div>
      <p className="text-slate-600">{template.description}</p>
      <section><h3 className="mb-2 font-semibold">Agent instructions</h3><p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">{template.instructions}</p></section>
      <section><h3 className="mb-2 font-semibold">Try asking</h3><ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">{template.samplePrompts.map((prompt) => <li key={prompt}>{prompt}</li>)}</ul></section>
      <p className="text-xs text-slate-500">Use Template opens an editable draft. An agent is created only after you review and save the form.</p>
      <div className="flex gap-3"><Button to={templateCreationPath(template.id)}>Use Template</Button><Button variant="secondary" onClick={onClose}>Close preview</Button></div>
    </div>
  </dialog>;
}
