// Pure business rules, kept free of Express/Mongoose so they are trivially unit-testable.
const SLA_MINUTES = { critical: 60, high: 240, medium: 1440, low: 4320 };

const TRANSITIONS = {
  open: ['investigating', 'resolved'],
  investigating: ['open', 'resolved'],
  resolved: ['open'], // reopen only
};

const slaDueAt = (severity, from = new Date()) =>
  new Date(new Date(from).getTime() + SLA_MINUTES[severity] * 60000);

const canTransition = (from, to) => (TRANSITIONS[from] || []).includes(to);

module.exports = { SLA_MINUTES, TRANSITIONS, slaDueAt, canTransition };
