import { formatDuration } from '../utils/format';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];

export default function StatsBar({ stats }) {
  const s = stats.byStatus || {};
  const sev = stats.bySeverity || {};
  const max = Math.max(1, ...SEVERITIES.map((k) => sev[k] || 0));
  const cards = [
    ['Open', s.open || 0],
    ['Investigating', s.investigating || 0],
    ['Resolved', s.resolved || 0],
    ['SLA breached', stats.slaBreached || 0, (stats.slaBreached || 0) > 0 ? 'bad' : ''],
    ['MTTA', formatDuration(stats.mtta)],
    ['MTTR', formatDuration(stats.mttr)],
  ];
  return (
    <section aria-label="Statistics">
      <div className="stats">
        {cards.map(([label, value, tone]) => (
          <div key={label} className={`card stat ${tone || ''}`}>
            <span className="stat-label">{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="card bars">
        <h3>By severity</h3>
        {SEVERITIES.map((k) => (
          <div key={k} className="bar-row">
            <span>{k}</span>
            <div className="bar"><div className={`fill sev-${k}`} style={{ width: `${((sev[k] || 0) / max) * 100}%` }} /></div>
            <span>{sev[k] || 0}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
