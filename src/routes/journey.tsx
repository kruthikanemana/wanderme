import { createFileRoute, Outlet } from '@tanstack/react-router';
export const Route = createFileRoute('/journey')({
  validateSearch: (search: Record<string, unknown>) => ({ region: typeof search['region'] === 'string' ? search['region'] : '', country: typeof search['country'] === 'string' ? search['country'] : '', mode: typeof search['mode'] === 'string' ? search['mode'] : 'sample', book: typeof search['book'] === 'string' ? search['book'] : '', action: typeof search['action'] === 'string' ? search['action'] : '' }),
  component: Outlet,
});
