import { useState } from 'react';
import { NEXT_STATUS, slaState } from '../utils/format';

const LABEL = { created: 'Created', status_change: 'Status', note: 'Note', edited: 'Edited' };

export default function IncidentDetail({ incident, onStatus, onNote, onDelete, onClose }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const run = async (fn) => {
    try { await fn(); setError(''); } catch (e) { setError(e.message); }
  };

  return (
    <aside className="card detail" aria-label="Incident detail">
      <div className="detail-head">
        <h2>{incident.title}</h2>
        <button className="link" onClick={onClose}>Close</button>
      </div>
      <p className="muted">{incident.service} · {incident.severity} · SLA {slaState(incident)} (due {new Date(incident.slaDueAt).toLocaleString()})</p>
      {incident.description && <p>{incident.description}</p>}
      {error && <p role="alert" className="error">{error}</p>}

      <div className="actions">
        {NEXT_STATUS[incident.status].map((s) => (
          <button key={s} onClick={() => run(() => onStatus(incident._id, s))}>Mark {s}</button>
        ))}
        <button className="danger" onClick={() => window.confirm('Delete this incident?') && run(() => onDelete(incident._id))}>Delete</button>
      </div>

      <form className="note" onSubmit={(e) => { e.preventDefault(); run(async () => { await onNote(incident._id, note); setNote(''); }); }}>
        <input placeholder="Add a note to the timeline" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <button type="submit" disabled={!note.trim()}>Add</button>
      </form>

      <h3>Timeline</h3>
      <ol className="timeline">
        {[...incident.events].reverse().map((ev, idx) => (
          <li key={idx}>
            <time>{new Date(ev.at).toLocaleString()}</time>
            <strong>{LABEL[ev.type]}</strong>
            {ev.type === 'status_change' && <span> {ev.from} → {ev.to}</span>}
            {ev.message && <span> — {ev.message}</span>}
          </li>
        ))}
      </ol>
    </aside>
  );
}
