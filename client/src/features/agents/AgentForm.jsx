import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveAgent } from '../../services/agents.service';
import { categoryMeta, statusMeta } from './agentMeta';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import FormField from '../../components/ui/FormField';

export default function AgentForm({ agent, initialValues, cancelTo }) {
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [values, setValues] = useState(() => agent ?? initialValues ?? { name: '', description: '', instructions: '', category: 'productivity', status: 'draft' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const change = (event) => { const { name, value } = event.target; setValues((old) => ({ ...old, [name]: value })); setFieldErrors((old) => ({ ...old, [name]: undefined })); };
  async function submit(event) {
    event.preventDefault(); if (saving) return;
    setError('');
    const invalid = {};
    for (const [key, max] of [['name', 100], ['description', 1000], ['instructions', 10000]]) if (!values[key].trim() || values[key].trim().length > max) invalid[key] = `Enter 1–${max.toLocaleString()} characters.`;
    setFieldErrors(invalid);
    if (Object.keys(invalid).length) { setError('Please check the highlighted fields.'); requestAnimationFrame(() => formRef.current?.elements.namedItem(Object.keys(invalid)[0])?.focus()); return; }
    setSaving(true);
    try { const saved = await saveAgent(values, agent?.id); navigate(`/agents/${saved.id}`); }
    catch (err) { setError(err.message); setSaving(false); }
  }
  return <Card className="max-w-3xl p-5 sm:p-7"><form ref={formRef} onSubmit={submit} className="space-y-6" aria-busy={saving}>
    {error && <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft p-4 text-sm text-danger">{error}</p>}
    <fieldset disabled={saving} className="space-y-5">
      {[['name', 'Name', 100], ['description', 'Description', 1000], ['instructions', 'Instructions', 10000]].map(([key, label, max]) => <FormField key={key} label={label} required error={fieldErrors[key]} description={key === 'instructions' ? `This is the agent's system prompt. ${values[key].length.toLocaleString()} / ${max.toLocaleString()} characters.` : `${values[key].length.toLocaleString()} / ${max.toLocaleString()} characters.`}>
        {key === 'name' ? <input name={key} value={values[key]} onChange={change} maxLength={max} className="w-full" autoComplete="off" /> : <textarea name={key} value={values[key]} onChange={change} maxLength={max} rows={key === 'instructions' ? 8 : 3} className="w-full resize-y" />}
      </FormField>)}
      <div className="grid gap-5 sm:grid-cols-2">{[['category', 'Category', categoryMeta], ['status', 'Status', statusMeta]].map(([key, label, options]) => <FormField key={key} label={label}><select name={key} value={values[key]} onChange={change} className="w-full">{Object.entries(options).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}</select></FormField>)}</div>
    </fieldset>
    <div className="flex flex-wrap gap-3 border-t border-line pt-5"><Button type="submit" loading={saving}>{saving ? 'Saving…' : agent ? 'Save changes' : 'Create agent'}</Button><Button variant="secondary" disabled={saving} onClick={() => navigate(cancelTo || (agent ? `/agents/${agent.id}` : '/agents'))}>Cancel</Button></div>
  </form></Card>;
}
