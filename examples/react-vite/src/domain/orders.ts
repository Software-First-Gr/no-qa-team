// Pure domain rules, unit-tested with coverage. The page code stays thin.

export type Role = 'customer' | 'staff' | 'admin';
export interface User { userName: string; displayName: string; role: Role }
export interface Book { id: number; title: string; author: string; price: number }
export interface OrderLine { bookId: number; title: string; quantity: number; unitPrice: number }
export interface Order { id: number; customer: string; placedOn: string; status: 'placed' | 'shipped' | 'cancelled'; lines: OrderLine[] }

/** Orders of this size or more get DISCOUNT_RATE off. */
export const DISCOUNT_THRESHOLD = 50;
export const DISCOUNT_RATE = 0.1;

const cents = (n: number) => Math.round(n * 100) / 100;

export function totals(lines: OrderLine[]) {
  if (lines.length === 0) throw new Error('An order needs at least one line.');
  if (lines.some((l) => l.quantity <= 0)) throw new Error('Quantities must be positive.');
  const subtotal = cents(lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0));
  const discount = subtotal >= DISCOUNT_THRESHOLD ? cents(subtotal * DISCOUNT_RATE) : 0;
  return { subtotal, discount, total: cents(subtotal - discount) };
}

export const euro = (n: number) => `€${n.toFixed(2)}`;

/** Which nav links a role sees. The server still checks every request. */
export function navFor(user: User | null): { to: string; label: string }[] {
  const links = [{ to: '/books', label: 'Books' }];
  if (user?.role === 'customer') links.push({ to: '/account/orders', label: 'My orders' });
  if (user?.role === 'staff' || user?.role === 'admin') links.push({ to: '/staff/orders', label: 'All orders' });
  if (user?.role === 'admin') links.push({ to: '/admin/users', label: 'Users' });
  return links;
}
