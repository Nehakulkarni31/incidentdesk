import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

vi.mock('./api', () => ({
  api: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pages: 1 }),
    stats: vi.fn().mockResolvedValue({}),
  },
}));

import { api } from './api';

test('selecting Overdue sends overdue=true to the list endpoint', async () => {
  render(<App />);
  await screen.findByRole('combobox', { name: 'SLA filter' });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'SLA filter' }), 'true');
  await vi.waitFor(() => {
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ overdue: 'true', page: 1 }));
  });
});
