import { Link, useParams } from 'react-router';
import { get } from '../api';
import { useAuth } from '../auth';
import { euro, totals, type Order } from '../domain/orders';
import { useLoad } from '../useLoad';
import { NotFound } from './Account';

function OrderTable({ orders, showCustomer = false }: { orders: Order[]; showCustomer?: boolean }) {
  return (
    <table>
      <thead><tr><th>Order</th>{showCustomer && <th>Customer</th>}<th>Placed</th><th>Status</th><th>Total</th></tr></thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id}>
            <td><Link to={`/orders/${o.id}`}>{o.id}</Link></td>
            {showCustomer && <td>{o.customer}</td>}
            <td>{o.placedOn}</td><td>{o.status}</td><td>{euro(totals(o.lines).total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MyOrders() {
  const { data } = useLoad(() => get<Order[]>('/api/my-orders'), []);
  if (!data) return <p>Loading…</p>;
  return <section data-settled><h1>My orders</h1><OrderTable orders={data} /></section>;
}

export function StaffOrders() {
  const { user } = useAuth();
  const { data } = useLoad(() => get<Order[]>('/api/orders'), []);
  if (!data) return <p>Loading…</p>;
  const revenue = data.filter((o) => o.status !== 'cancelled').reduce((sum, o) => sum + totals(o.lines).total, 0);
  return (
    <section data-settled>
      <h1>All orders</h1>
      <OrderTable orders={data} showCustomer />
      {/* Staff manage orders; only admins see the money. */}
      {user?.role === 'admin' && <p data-e2e-section="revenue">Revenue: {euro(revenue)}</p>}
    </section>
  );
}

/** Signed-in only. Whose order it is, the SERVER decides: not yours = 404 = "not found". */
export function OrderDetail() {
  const { id } = useParams();
  const { data, missing } = useLoad(() => get<Order>(`/api/orders/${id}`), [id]);
  if (missing) return <NotFound message="No such order." />;
  if (!data) return <p>Loading…</p>;
  const t = totals(data.lines);
  return (
    <section data-settled>
      <h1>Order {data.id}</h1>
      <p>Customer: {data.customer} · placed {data.placedOn} · {data.status}</p>
      <table>
        <tbody>
          {data.lines.map((l) => <tr key={l.bookId}><td>{l.title}</td><td>{l.quantity}</td><td>{euro(l.quantity * l.unitPrice)}</td></tr>)}
          <tr><td>Discount</td><td /><td>−{euro(t.discount)}</td></tr>
          <tr><th>Total</th><th /><th>{euro(t.total)}</th></tr>
        </tbody>
      </table>
    </section>
  );
}
