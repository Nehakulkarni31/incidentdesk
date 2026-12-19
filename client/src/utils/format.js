export function formatDuration(ms) {
  if (ms == null) return '—';
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

// 'met' / 'breached' for resolved incidents, 'on-track' / 'breached' for active ones
export function slaState(incident, now = Date.now()) {
  const due = new Date(incident.slaDueAt).getTime();
  if (incident.status === 'resolved') return new Date(incident.resolvedAt).getTime() <= due ? 'met' : 'breached';
  return now > due ? 'breached' : 'on-track';
}

export const NEXT_STATUS = {
  open: ['investigating', 'resolved'],
  investigating: ['open', 'resolved'],
  resolved: ['open'],
}; // mirrors the server rules; the server remains the source of truth
