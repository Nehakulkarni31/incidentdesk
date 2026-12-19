const { slaDueAt, canTransition, SLA_MINUTES } = require('../src/services/workflow');

describe('workflow rules', () => {
  test('SLA due date is severity based', () => {
    const base = new Date('2026-01-01T00:00:00Z');
    expect(slaDueAt('critical', base).toISOString()).toBe('2026-01-01T01:00:00.000Z');
    expect(slaDueAt('low', base).getTime() - base.getTime()).toBe(SLA_MINUTES.low * 60000);
  });

  test.each([
    ['open', 'investigating', true],
    ['open', 'resolved', true],
    ['investigating', 'open', true],
    ['resolved', 'open', true],
    ['resolved', 'investigating', false],
    ['open', 'open', false],
    ['open', 'banana', false],
  ])('%s -> %s allowed=%s', (from, to, ok) => {
    expect(canTransition(from, to)).toBe(ok);
  });
});
