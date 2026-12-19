import { formatDuration, slaState } from './format';

describe('formatDuration', () => {
  test.each([
    [null, '—'],
    [45 * 60000, '45m'],
    [90 * 60000, '1h 30m'],
    [26 * 3600000, '1d 2h'],
  ])('%s -> %s', (ms, out) => expect(formatDuration(ms)).toBe(out));
});

describe('slaState', () => {
  const now = Date.parse('2026-01-02T00:00:00Z');
  test('active before due is on-track, after due is breached', () => {
    expect(slaState({ status: 'open', slaDueAt: '2026-01-02T01:00:00Z' }, now)).toBe('on-track');
    expect(slaState({ status: 'open', slaDueAt: '2026-01-01T23:00:00Z' }, now)).toBe('breached');
  });
  test('resolved compares resolvedAt to due', () => {
    expect(slaState({ status: 'resolved', slaDueAt: '2026-01-01T10:00:00Z', resolvedAt: '2026-01-01T09:00:00Z' }, now)).toBe('met');
    expect(slaState({ status: 'resolved', slaDueAt: '2026-01-01T10:00:00Z', resolvedAt: '2026-01-01T11:00:00Z' }, now)).toBe('breached');
  });
});
