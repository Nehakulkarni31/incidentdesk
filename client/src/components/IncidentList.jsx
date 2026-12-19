import { slaState } from '../utils/format';

export default function IncidentList({ items, onSelect, selectedId }) {
  if (!items.length) return <p className="muted">No incidents match these filters.</p>;
  return (
    <ul className="list">
      {items.map((i) => {
        const sla = slaState(i);
        return (
          <li key={i._id}>
            <button className={`row ${selectedId === i._id ? 'active' : ''}`} onClick={() => onSelect(i._id)}>
              <span className={`badge sev-${i.severity}`}>{i.severity}</span>
              <span className="title">{i.title}<small> · {i.service}</small></span>
              <span className={`pill st-${i.status}`}>{i.status}</span>
              <span className={`pill sla-${sla}`}>SLA {sla}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
