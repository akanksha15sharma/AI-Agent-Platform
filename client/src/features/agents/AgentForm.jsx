import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveAgent } from '../../services/agents.service';
import { categoryMeta, statusMeta } from './agentMeta';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';

export default function AgentForm({ agent, initialValues, cancelTo }) {
  const navigate = useNavigate();
  const [values, setValues] = useState(() => agent ?? initialValues ?? { name: '', description: '', instructions: '', category: 'productivity', status: 'draft' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (event) => setValues((old) => ({ ...old, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (['name', 'description', 'instructions'].some((key) => !values[key].trim())) { setError('Name, description, and instructions cannot be blank.'); return; }
    setSaving(true);
    try { const saved = await saveAgent(values, agent?.id); navigate(`/agents/${saved.id}`); }
    catch (err) { setError(err.message); setSaving(false); }
  }
  const inputClass = 'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-brand-600';
  return <Card className="max-w-3xl p-6"><form onSubmit={submit} className="space-y-5" aria-busy={saving}>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <fieldset disabled={saving} className="space-y-5">
      {[['name', 'Name', 100], ['description', 'Description', 1000], ['instructions', 'Instructions', 10000]].map(([key, label, max]) => <label key={key} className="block text-sm font-medium">{label}{key === 'name' ? <input name={key} value={values[key]} onChange={change} required maxLength={max} className={inputClass} /> : <textarea name={key} value={values[key]} onChange={change} required maxLength={max} rows={key === 'instructions' ? 7 : 3} className={inputClass} />}</label>)}
      <div className="grid gap-5 sm:grid-cols-2">{[['category', 'Category', categoryMeta], ['status', 'Status', statusMeta]].map(([key, label, options]) => <label key={key} className="text-sm font-medium">{label}<select name={key} value={values[key]} onChange={change} className={inputClass}>{Object.entries(options).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}</select></label>)}</div>
    </fieldset>
    <div className="flex gap-3"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : agent ? 'Save changes' : 'Create agent'}</Button><Button variant="secondary" disabled={saving} onClick={() => navigate(cancelTo || (agent ? `/agents/${agent.id}` : '/agents'))}>Cancel</Button></div>
  </form></Card>;
}
