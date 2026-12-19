import { useState } from 'react';

const empty = { title: '', service: '', severity: 'medium', description: '' };

export default function IncidentForm({ onSubmit }) {
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(form);
      setForm(empty);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Log an incident</h2>
      <input required minLength={3} maxLength={120} placeholder="Title" value={form.title} onChange={set('title')} />
      <input required maxLength={60} placeholder="Service (e.g. payments)" value={form.service} onChange={set('service')} />
      <select aria-label="Severity" value={form.severity} onChange={set('severity')}>
        {['low', 'medium', 'high', 'critical'].map((s) => <option key={s}>{s}</option>)}
      </select>
      <textarea maxLength={1000} placeholder="Description (optional)" value={form.description} onChange={set('description')} />
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Logging…' : 'Log incident'}</button>
    </form>
  );
}
