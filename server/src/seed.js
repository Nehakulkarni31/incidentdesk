require('dotenv').config();
const mongoose = require('mongoose');
const Incident = require('./models/Incident');
const { slaDueAt } = require('./services/workflow');

const H = 3600000;
const rows = [
  ['Checkout API returning 502', 'payments', 'critical', 'resolved', 30, 3],
  ['Disk usage above 90% on log node', 'logging', 'medium', 'resolved', 20, 6],
  ['Elevated p95 latency on search', 'search', 'high', 'resolved', 50, 5],
  ['Redis eviction spikes', 'cache', 'medium', 'resolved', 90, 30],
  ['TLS certificate expires in 48h', 'edge-proxy', 'high', 'investigating', 4, null],
  ['Intermittent login failures', 'auth', 'critical', 'investigating', 1, null],
  ['CI runners stuck in queue', 'ci', 'low', 'open', 2, null],
  ['Email delivery delayed', 'notifications', 'medium', 'open', 30, null],
  ['Backup job failed twice', 'database', 'high', 'open', 6, null],
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/incidentdesk');
  await Incident.deleteMany({});
  const docs = rows.map(([title, service, severity, status, hoursAgo, resolveAfterH]) => {
    const createdAt = new Date(Date.now() - hoursAgo * H);
    const ack = status !== 'open' ? new Date(createdAt.getTime() + 0.2 * H) : null;
    const resolvedAt = status === 'resolved' ? new Date(createdAt.getTime() + resolveAfterH * H) : null;
    const events = [{ type: 'created', message: 'Incident logged', at: createdAt }];
    if (ack) events.push({ type: 'status_change', from: 'open', to: 'investigating', message: 'On it', at: ack });
    if (resolvedAt) events.push({ type: 'status_change', from: 'investigating', to: 'resolved', message: 'Fix deployed', at: resolvedAt });
    return { title, service, severity, status, slaDueAt: slaDueAt(severity, createdAt), acknowledgedAt: ack, resolvedAt, events, createdAt, updatedAt: createdAt };
  });
  await Incident.collection.insertMany(docs); // bypass timestamps so backdated createdAt is kept
  console.log(`Seeded ${docs.length} incidents`);
  await mongoose.disconnect();
})();
