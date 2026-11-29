import { Link } from 'react-router';
import { get } from '../api';
import { useAuth } from '../auth';
import { euro, totals, type Order } from '../domain/orders';
import { useLoad } from '../useLoad';

/**
 * A staff panel on the public home page. Hiding it here is only the screen's half of the job: the data comes from
 * /api/orders, which the SERVER refuses to anyone but staff. The access matrix checks the screen's half
 * (data-e2e-section); test the API's half on its own.
 */
function OpenOrdersPanel() {
  const { data } = useLoad(() => get<Order[]>('/api/orders'), []);
  const open = (data ?? []).filter((o) => o.status === 'placed');
  return (
    <aside data-e2e-section="open-orders">
      <h2>Open orders</h2>
      <p>{data ? `${open.length} open, worth ${euro(open.reduce((sum, o) => sum + totals(o.lines).total, 0))}` : 'Loading…'}</p>
    </aside>
  );
}

export function Home() {
  const { user, loading } = useAuth();
  const staff = user?.role === 'staff' || user?.role === 'admin';
  // Settled only once we know who is looking: the matrix must not judge the page before the panel could appear.
  return (
    <section data-settled={loading ? undefined : ''}>
      <h1>Bookshop</h1>
      <p>A tiny shop that exists to be tested. Five kinds of visitor, nine pages.</p>
      <p><Link to="/books">Browse the books</Link></p>
      {staff && <OpenOrdersPanel />}
    </section>
  );
}
