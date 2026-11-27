import { describe, expect, it } from 'vitest';
import { navFor, totals, euro, type OrderLine, type User } from '../src/domain/orders';

const line = (unitPrice: number, quantity = 1): OrderLine => ({ bookId: 1, title: 'A', quantity, unitPrice });
const user = (role: User['role']): User => ({ userName: 'x', displayName: 'X', role });

describe('totals', () => {
  it('has no discount under the threshold', () => {
    expect(totals([line(20), line(29.99)])).toEqual({ subtotal: 49.99, discount: 0, total: 49.99 });
  });
  it('takes ten percent off at the threshold', () => {
    expect(totals([line(25), line(25)])).toEqual({ subtotal: 50, discount: 5, total: 45 });
  });
  it('multiplies quantity', () => {
    expect(totals([line(10, 3)]).subtotal).toBe(30);
  });
  it('refuses empty orders and non-positive quantities', () => {
    expect(() => totals([])).toThrow(/at least one line/);
    expect(() => totals([line(10, 0)])).toThrow(/positive/);
  });
});

describe('navFor', () => {
  const labels = (u: User | null) => navFor(u).map((l) => l.label);
  it('shows only books when signed out', () => expect(labels(null)).toEqual(['Books']));
  it('shows a customer their orders', () => expect(labels(user('customer'))).toEqual(['Books', 'My orders']));
  it('shows staff all orders', () => expect(labels(user('staff'))).toEqual(['Books', 'All orders']));
  it('shows an admin everything', () => expect(labels(user('admin'))).toEqual(['Books', 'All orders', 'Users']));
});

it('formats euros', () => expect(euro(4.5)).toBe('€4.50'));
