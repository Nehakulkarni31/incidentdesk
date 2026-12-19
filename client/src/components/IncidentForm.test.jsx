import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IncidentForm from './IncidentForm';

test('submits entered values with default severity', async () => {
  const onSubmit = vi.fn().mockResolvedValue();
  render(<IncidentForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByPlaceholderText('Title'), 'DB down');
  await userEvent.type(screen.getByPlaceholderText(/service/i), 'orders');
  await userEvent.click(screen.getByRole('button', { name: /log incident/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'DB down', service: 'orders', severity: 'medium' }));
});

test('shows server error and keeps the form values', async () => {
  const onSubmit = vi.fn().mockRejectedValue(new Error('Validation failed: Title is required'));
  render(<IncidentForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByPlaceholderText('Title'), 'DB down');
  await userEvent.type(screen.getByPlaceholderText(/service/i), 'orders');
  await userEvent.click(screen.getByRole('button', { name: /log incident/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Validation failed');
  expect(screen.getByPlaceholderText('Title')).toHaveValue('DB down');
});
